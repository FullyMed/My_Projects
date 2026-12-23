<?php

// Only ever included by a page. Opened on its own it has nothing to show.
if (!defined('SITE_PATH')) {
    http_response_code(404);
    exit;
}

?>
    </main>

    <footer class="footer">
        <div class="footer-content">
            <div class="footer-section">
                <h2>About Prambanan Batik</h2>
                <p>We list our batik here with photos, prices and customer reviews. When you're ready to buy, you check out on Shopee or Tokopedia.</p>
            </div>
            <div class="footer-section">
                <h2>Links</h2>
                <ul>
                    <li><a href="<?php echo SITE_PATH; ?>/">Home</a></li>
                    <li><a href="<?php echo SITE_PATH; ?>/products.php">Batik collection</a></li>
                    <li><a href="<?php echo SITE_PATH; ?>/terms.php">Terms of Use</a></li>
                    <li><a href="<?php echo SITE_PATH; ?>/privacy.php">Privacy Policy</a></li>
                </ul>
            </div>
            <div class="footer-section">
                <h2>Buy online</h2>
                <p><a href="https://shopee.co.id/search?keyword=prambanan%20batik" target="_blank" rel="noopener noreferrer">Find us on Shopee<span class="visually-hidden"> (opens in a new tab)</span></a></p>
            </div>
        </div>
        <div class="footer-bottom">
            <p>&copy; <?php echo date('Y'); ?> <?php echo SITE_NAME; ?>. All rights reserved.</p>
            <p class="footer-legal-links">
                <a href="<?php echo SITE_PATH; ?>/terms.php">Terms of Use</a>
                <span aria-hidden="true">·</span>
                <a href="<?php echo SITE_PATH; ?>/privacy.php">Privacy Policy</a>
            </p>
        </div>
    </footer>
    <script src="<?php echo asset_url('assets/js/main.js'); ?>"></script>
    <?php if (!empty($load_cloth)): ?>
        <?php // The 3D cloth: home page only. It's a module, so old browsers skip it and keep the still picture. ?>
        <script type="module" src="<?php echo asset_url('assets/js/cloth.js'); ?>"></script>
    <?php endif; ?>
</body>
</html>
