import { useEffect } from "react";
import { useLocation } from "wouter";

const SITE_NAME = "PX Mart Finder";
const SITE_URL = "https://px-mart-finder.netlify.app";

/** Finds the tag in <head>, or adds it, and sets one attribute. Null removes the tag. */
function setHeadTag(tag: "meta" | "link", key: [string, string], attr: string, value: string | null) {
  let el = document.head.querySelector(`${tag}[${key[0]}="${key[1]}"]`);
  if (value === null) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement(tag);
    el.setAttribute(key[0], key[1]);
    document.head.appendChild(el);
  }
  el.setAttribute(attr, value);
}

export function usePageMeta(title: string, description: string, { notFound = false } = {}) {
  const [path] = useLocation();

  useEffect(() => {
    document.title = title ? `${title} | ${SITE_NAME}` : SITE_NAME;
    setHeadTag("meta", ["name", "description"], "content", description);

    // The server answers 200 for every URL, so this is what tells a search engine a page isn't real.
    setHeadTag("meta", ["name", "robots"], "content", notFound ? "noindex" : null);

    // Searches and filters are views of one page, so the query string is left out.
    setHeadTag("link", ["rel", "canonical"], "href", notFound ? null : `${SITE_URL}${path}`);
  }, [title, description, notFound, path]);
}
