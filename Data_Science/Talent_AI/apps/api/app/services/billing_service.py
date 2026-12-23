"""Stripe subscription billing.

`tenants.plan`/`tenants.stripe_customer_id` are only ever written from this
module, and only from `handle_stripe_event` -- never from
`create_checkout_session`, even though it runs first. That's deliberate, not
an oversight: `tenants` has no UPDATE policy for regular tenant members (only
`tenants_select_own`, a SELECT -- see supabase/migrations/0005/0007), so a
caller's own RLS-scoped client couldn't write those columns even if this
code tried to. Stripe creates the customer during Checkout if none exists
yet (`customer_email=`, no `customer=`); the webhook is what persists the
resulting id, once Stripe's signature has verified the event is genuine.

This is one of two modules that touch the Supabase `service_role` key (via
`admin_client.get_admin_client` -- see that module's docstring for why it
exists at all and why it's kept to exactly two call sites). Every other
write in this codebase goes through the caller's own JWT-scoped client -- a
webhook is one of the two places that's structurally different, because
Stripe's call carries no Supabase user session to scope a client with. The
trust boundary here is `stripe.Webhook.construct_event`'s HMAC signature
check, not RLS -- the same way any webhook-based integration (GitHub, etc.)
has to work. Nothing in this module reads `get_admin_client()` before that
signature check passes.
"""

from __future__ import annotations

import stripe
from supabase import Client

from ..config import settings
from ..deps import CurrentUser
from ..messages import BILLING_NOT_SET_UP
from .admin_client import get_admin_client
from .db_utils import fetch_one

PLAN_FOR_SUBSCRIPTION_STATUS = {
    "active": "pro",
    "trialing": "pro",
}
DEFAULT_PLAN = "trial"

# A subscription in any of these still exists and can still charge the
# customer, whatever plan we show them.
OPEN_SUBSCRIPTION_STATUSES = {"active", "trialing", "past_due", "unpaid", "paused"}


def _require_configured() -> None:
    if not (settings.stripe_secret_key and settings.stripe_price_id):
        raise RuntimeError(BILLING_NOT_SET_UP)
    stripe.api_key = settings.stripe_secret_key


def create_checkout_session(
    *, client: Client, user: CurrentUser, success_url: str, cancel_url: str
) -> str:
    """The URL to send the user to: Stripe Checkout, or the billing portal if
    they already have a subscription. A failed renewal puts a tenant back on
    Trial, so the page offers "Upgrade" again while the old subscription is
    still open, and a second checkout would bill them twice."""
    _require_configured()

    tenant_row = fetch_one(
        client.table("tenants").select("stripe_customer_id").eq("id", user.tenant_id)
    )
    customer_id = (tenant_row or {}).get("stripe_customer_id")

    if customer_id:
        subscriptions = stripe.Subscription.list(customer=customer_id, status="all", limit=100)
        if any(s.status in OPEN_SUBSCRIPTION_STATUSES for s in subscriptions.data):
            return stripe.billing_portal.Session.create(customer=customer_id, return_url=cancel_url).url

    customer_kwargs: dict = {"customer": customer_id} if customer_id else {}
    if not customer_id:
        profile = fetch_one(client.table("profiles").select("email").eq("id", user.user_id))
        if profile and profile.get("email"):
            customer_kwargs["customer_email"] = profile["email"]

    session = stripe.checkout.Session.create(
        mode="subscription",
        line_items=[{"price": settings.stripe_price_id, "quantity": 1}],
        success_url=success_url,
        cancel_url=cancel_url,
        # Belt-and-suspenders tenant tagging: set on both the Checkout
        # Session and the Subscription it creates, so the webhook can find
        # the right tenant on the very first checkout, before any
        # stripe_customer_id has ever been synced back to `tenants`.
        metadata={"tenant_id": user.tenant_id},
        subscription_data={"metadata": {"tenant_id": user.tenant_id}},
        **customer_kwargs,
    )
    return session.url


def create_billing_portal_session(*, client: Client, user: CurrentUser, return_url: str) -> str:
    _require_configured()

    tenant_row = fetch_one(
        client.table("tenants").select("stripe_customer_id").eq("id", user.tenant_id)
    )
    customer_id = (tenant_row or {}).get("stripe_customer_id")
    if not customer_id:
        raise ValueError("You don't have a subscription yet. Upgrade to Pro first, then you can manage billing here.")

    session = stripe.billing_portal.Session.create(customer=customer_id, return_url=return_url)
    return session.url


def _set_tenant_plan(*, tenant_id: str, plan: str, stripe_customer_id: str | None = None) -> None:
    admin = get_admin_client()
    update: dict = {"plan": plan}
    if stripe_customer_id:
        update["stripe_customer_id"] = stripe_customer_id
    admin.table("tenants").update(update).eq("id", tenant_id).execute()


def _tenant_id_for_customer(customer_id: str) -> str | None:
    admin = get_admin_client()
    row = (
        admin.table("tenants")
        .select("id")
        .eq("stripe_customer_id", customer_id)
        .limit(1)
        .execute()
        .data
    )
    return row[0]["id"] if row else None


def _plan_now(customer_id: str) -> str:
    """The plan a customer's subscriptions give them right now, asked from Stripe.

    An event only says what was true when Stripe created it. Deliveries can
    arrive out of order, and Stripe retries a failed one for days, so an old
    "active" could hand Pro back to someone who has since cancelled. And it's
    about one subscription: someone who cancels and subscribes again has two,
    and the old one ending mustn't take Pro away. If Stripe can't be reached
    this raises, the webhook answers 500, and Stripe retries."""
    try:
        subscriptions = stripe.Subscription.list(customer=customer_id, status="all", limit=100).data
    except stripe.InvalidRequestError as exc:
        if exc.code != "resource_missing":
            raise
        subscriptions = []  # the customer was deleted in Stripe
    plans = {PLAN_FOR_SUBSCRIPTION_STATUS.get(s.status, DEFAULT_PLAN) for s in subscriptions}
    return "pro" if "pro" in plans else DEFAULT_PLAN


def handle_stripe_event(*, payload: bytes, sig_header: str) -> None:
    if not (settings.stripe_secret_key and settings.stripe_webhook_secret):
        raise RuntimeError(BILLING_NOT_SET_UP)
    stripe.api_key = settings.stripe_secret_key

    # Raises stripe.error.SignatureVerificationError / ValueError on a bad or
    # forged payload -- the router turns that into a 400 before we ever look
    # at the event's contents.
    event = stripe.Webhook.construct_event(payload, sig_header, settings.stripe_webhook_secret)

    # stripe-python v15+ hands back typed StripeObjects (e.g. a Session), not
    # plain dicts -- calling .get() on one raises. Flatten to a plain dict
    # (recursively) so the lookups below are ordinary dict access.
    event_type = event["type"]
    raw_obj = event["data"]["object"]
    obj = raw_obj.to_dict() if hasattr(raw_obj, "to_dict") else raw_obj

    if event_type == "checkout.session.completed":
        tenant_id = (obj.get("metadata") or {}).get("tenant_id")
        customer_id = obj.get("customer")
        # Listing subscriptions with no customer would list everybody's.
        if tenant_id and customer_id:
            _set_tenant_plan(tenant_id=tenant_id, plan=_plan_now(customer_id), stripe_customer_id=customer_id)

    elif event_type in ("customer.subscription.updated", "customer.subscription.deleted"):
        customer_id = obj.get("customer")
        tenant_id = (obj.get("metadata") or {}).get("tenant_id") or _tenant_id_for_customer(customer_id)
        if tenant_id and customer_id:
            _set_tenant_plan(tenant_id=tenant_id, plan=_plan_now(customer_id))

    # Every other event type (invoice.paid, payment_method.attached, ...) is
    # ignored -- these three are the only ones plan sync depends on.
