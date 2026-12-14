<?php
/**
 * Suggested privacy-policy text for the plugin.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Privacy;
defined( 'ABSPATH' ) || exit;
final class PolicyContent {
	public function register(): void {
		add_action( 'admin_init', array( $this, 'add_policy_content' ) );
	}
	public function add_policy_content(): void {
		if ( ! function_exists( 'wp_add_privacy_policy_content' ) ) {
			return;
		}
		$content = self::build_content();
		wp_add_privacy_policy_content(
			__( 'Blakol Configurator', 'blakol-configurator' ),
			wp_kses_post( $content )
		);
	}
	public static function build_content(): string {
		$intro = __(
			'When you customise products on this site using Blakol Configurator, the form template you used, the product you customised, the values you entered, any files you uploaded, and timestamps are stored in this site\'s database. If you are logged in, your user account ID is linked to the configuration.',
			'blakol-configurator'
		);
		$storage = __(
			'Configurations and uploaded files are stored on this site, in dedicated custom database tables and a private upload sub-directory. Nothing is transmitted to Blakol.',
			'blakol-configurator'
		);
		$retention = __(
			'Configurations placed as part of an order are retained for as long as the order itself is retained, so order history and downloads remain consistent. Draft, in-cart, or abandoned configurations may be automatically deleted after a configurable retention window set by the site administrator.',
			'blakol-configurator'
		);
		$rights = __(
			'You can request a copy of your configuration data, or its erasure, via this site\'s Tools → Export Personal Data and Tools → Erase Personal Data screens. On erasure, configurations linked to a completed order are anonymised but retained for order-history integrity; all other configurations and uploaded files are removed.',
			'blakol-configurator'
		);
		$extra = (string) apply_filters( 'blakol_cfw_privacy_policy_paragraphs', '' );
		return sprintf(
			'<p>%s</p><p>%s</p>%s<p>%s</p><p>%s</p>',
			esc_html( $intro ),
			esc_html( $storage ),
			$extra,
			esc_html( $retention ),
			esc_html( $rights )
		);
	}
}
