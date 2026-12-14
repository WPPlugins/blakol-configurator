=== Blakol Configurator – Product Options for WooCommerce ===
Contributors: mihannsell
Tags: woocommerce, product-options, product-addons, customizer, configurator
Requires at least: 7.0
Tested up to: 7.1
Requires PHP: 7.4
Stable tag: 1.0.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Add product options to WooCommerce: text, choices, dates and image uploads on the product page, shown in the cart, checkout and orders.

== Description ==

**Blakol Configurator** turns any WooCommerce product into a customizable one. Add a text field for an engraving, a dropdown for the fabric, an image upload for a logo, a multistep wizard for a complex bespoke order — and the customer's choices flow automatically into the cart, the checkout, the order email, and the admin order detail.

No coding is needed. It works with HPOS, the WooCommerce Cart and Checkout blocks, and WPML, Polylang and TranslatePress.

= How it works =

* **Own database tables.** Forms, fields, steps and customer configurations are stored in the plugin's own database tables.
* **HPOS compatible.** Order data is read and written through WooCommerce's CRUD functions, with High-Performance Order Storage on, off or syncing.
* **Light frontend.** The product-page script is plain JavaScript without jQuery, under 25 KB gzipped.
* **Free version.** Unlimited forms, fields and steps, 13 field types, flat-fee and percentage prices, and multistep forms. It never expires.

= Free features =

* 13 field types — text, textarea, number, email, telephone, dropdown, radio buttons, checkbox, checkbox group, date picker, basic file upload (images, up to your site's upload size limit), display-only HTML/heading/paragraph, and a separator line.
* Embedded display mode on the product page.
* Multistep wizard — as many steps as you need, shown in order.
* No limits on the number of forms, fields or steps.
* Assign a form to single products, or to a whole category, a tag or every product at once. Priorities decide which form shows when several match, and the forms list shows where each form wins.
* Simple conditional logic — show or hide a field based on another field's value.
* Flat-fee or percentage pricing on any field — one amount per field.
* "Customized" badge and read-only configuration viewer in the cart.
* Selections shown in cart, checkout, order emails, and admin order detail.
* A form builder in the WordPress admin: add fields, edit them side by side, and change their order by dragging.
* WPML, Polylang, and TranslatePress compatibility.
* HPOS, block themes, the Cart and Checkout blocks, page-cache plugin compatibility, multi-currency switchers.
* GDPR data exporter and eraser (WP Privacy Tools integration).
* Developer API — PHP hooks, JS event system, REST API for FORMs.

= Blakol Configurator Pro =

Pro will be a separate plugin, not part of this one. It will add:

* 15 additional field types — Advanced Swatches (colour, image or HTML, single or multiple choice), Layered Swatches (choices drawn as layers on one product picture), range slider, multi-select, hidden field, time picker, date range, signature pad, address autocomplete, product-as-field, extended file upload (PDF/SVG/AI up to 50 MB; SVG files are cleaned before they are stored), repeater groups, data table, section box, and a summary of the shopper's choices.
* The configurator in a pop-up window, opened by its own button or by Add to cart, with theme-overridable templates.
* A visual flow builder: steps as cards joined by arrows, a router that opens a different branch for each answer or for each product variation, and a live preview.
* Branching steps (skip steps based on customer choices).
* Sticky summary panel in multistep mode.
* Form templates library; duplicate forms; import/export forms as JSON.
* Advanced pricing — a separate price for each option, per-character, per-word, math formulas referencing other fields, lookup tables (width × height grids), override-base-price, name-your-price, tiered/bulk pricing, per-user-role pricing.
* Full conditional logic — AND/OR/nested rule groups, conditions on cart total, user role, date/time, and per-variation visibility.
* Edit-from-cart, save and resume, share configuration by URL, PDF export, customer-facing presets, quote-request flow.
* Built-in translation panel with auto-translate via DeepL, Google Cloud Translation or OpenAI (your own API key).
* WooCommerce Subscriptions and WooCommerce Bookings integrations.

= Integrations =

* WooCommerce 11.2+ (tested up to 11.3).
* WooCommerce HPOS (High-Performance Order Storage) — fully compatible.
* WooCommerce Cart and Checkout blocks.
* WPML, Polylang, TranslatePress (free) and Blakol Configurator's own translation panel (Pro).
* Variable products — parent-level fields free; per-variation conditional fields Pro.

= Developer-friendly =

PHP filters and actions, JavaScript events and a REST API for FORMs let you extend the plugin and react to what shoppers do, without editing its code.

= Source code =

The compressed scripts and styles in `assets/admin/build` and `assets/frontend/build` are built with [@wordpress/scripts](https://www.npmjs.com/package/@wordpress/scripts) from the readable source shipped with the plugin in `assets/admin/src` and `assets/frontend/src`. To rebuild them: `npm install`, then `npm run build`.

= Privacy =

Everything shoppers enter is stored on your own site. The free plugin sends nothing about your shop or your customers to Blakol or to anyone else — see **External services** below.

GDPR data exporter and eraser are wired into WordPress's Privacy Tools — customers can request, download, or delete their saved configurations through the standard WP privacy workflow.

== External services ==

**This plugin (the free version) uses no external service.** Neither your server nor your shoppers' browsers contact any outside server because of it: no usage data, no licence check, no fonts or scripts from other sites. It asks no question about sharing usage data, and its updates come only from WordPress.org. The optional "Powered by Blakol" link under a form (off unless you turn it on in Configurator Settings) is an ordinary link to blakol.eu: nothing is sent unless someone clicks it.

== Installation ==

= Standard install =

1. In your WordPress admin, go to **Plugins → Add New**.
2. Search for **"Blakol Configurator"**.
3. Click **Install Now**, then **Activate**.
4. Make sure **WooCommerce** is also installed and activated (version 11.2 or later).

Or upload manually:

1. Download the plugin ZIP from [wordpress.org/plugins/blakol-configurator](https://wordpress.org/plugins/blakol-configurator/).
2. In WordPress admin, go to **Plugins → Add New → Upload Plugin**, select the ZIP, click **Install Now**.
3. Activate the plugin.

= Configure your first form =

1. Go to **WooCommerce → Configurator** in the WordPress admin.
2. Click **Create your first FORM**, type a name (e.g. "T-Shirt Customizer") and click **Create FORM**.
3. Click **Add field** and pick a field type. Set it up (label, required, options if it has them) and click **OK**.
4. Repeat for as many fields as you need, then click **Save**.
5. Open a WooCommerce product. In the **Configurator FORMs** box in the right-hand column, choose your form in **Add a FORM**, then click **Update**.
6. Visit the product page on the frontend — the form is there.

That's it. The customer's selections will appear under the cart line item, in the checkout summary, in the order confirmation email, and in the admin order detail screen.

== Frequently Asked Questions ==

= Does the free version expire? =

No. It has no time limit, no licence key and no limit on the number of forms, fields or steps.

= What's the difference between free and Pro? =

The free version includes 13 field types, conditional logic, a flat fee or percentage on any field, multistep forms, unlimited forms, fields and steps, and the cart, checkout and order display. Pro will be a separate plugin that adds 15 more field types, step branching, advanced pricing (a price for each option, formulas, lookup tables, tiered and per-role pricing), edit-from-cart, save-and-resume, PDF export, quote-request flow, built-in translation panel with auto-translate, and integrations with WooCommerce Subscriptions and Bookings.

= Is it compatible with HPOS (High-Performance Order Storage)? =

Yes. Every order read and write goes through WooCommerce's official CRUD APIs (`wc_get_order()`, `$order->update_meta_data()`, `$item->get_meta()`). The same plugin works whether HPOS is on, off, or syncing — no separate code paths.

= Does it work with the WooCommerce Cart and Checkout blocks? =

Yes. Selections appear under the cart line item in both the classic cart and the block-based cart. The "Customized" badge and the configuration viewer work in both.

= Is it multilingual? =

Yes. Plugin UI strings ship with `.pot` for translation. Form labels, options, help text, and step titles register automatically with WPML, Polylang, and TranslatePress on the free tier. Pro adds a built-in side-by-side translation panel (no third-party plugin required) and auto-translate via DeepL, Google Cloud Translation, or OpenAI using your own API key.

= How does the plugin affect page speed? =

The product-page script is under 25 KB gzipped, plain JavaScript without jQuery. Product pages without a form do not load the plugin's scripts or styles.

= Will it work with my theme? =

Yes for any theme that follows the WooCommerce template standard. The configurator hooks `woocommerce_before_add_to_cart_button` (classic templates) and ships with block-template compatibility for Site Editor themes. If your theme changes the add-to-cart area heavily and the form doesn't show, tell us in the support forum.

= How does the upgrade to Pro work? =

Pro will be a separate plugin, and only one of the two runs at a time: activate Pro, then delete the free version. Your forms, fields, conditions and pricing carry over, because both versions use the same data. If you go back to the free version, your forms keep working with the free features.

= Where can I report a bug or request a feature? =

In the [WordPress.org plugin support forum](https://wordpress.org/support/plugin/blakol-configurator/).

= Is there a developer API? =

Yes. PHP filters and actions, JavaScript events and a REST API for FORMs.

== Screenshots ==

1. The admin form builder. Add fields from 13 types — text, choices, dates, image uploads and more — and arrange them by dragging.
2. Embedded mode on a real product page. The customer fills the form inline, before the add-to-cart button.
3. Multistep wizard with progress bar. The steps are shown in order.
4. Conditional logic builder. Show or hide a field based on what the customer selects — no code, just a rule picker.
5. The cart. Selections appear automatically under the line item with a "Customized" badge linking to a read-only modal.

== Changelog ==

= 1.0.0 =
* Initial release.
* 13 free field types, conditional logic, flat-fee and percentage pricing, multistep wizards, no limits on forms, fields or steps, HPOS support, cart/checkout/order display, WPML/Polylang/TranslatePress compatibility, GDPR exporter/eraser, developer API.

== Upgrade Notice ==

= 1.0.0 =
Initial release. Install fresh — no upgrade path from any previous version (this is the first).
