<?php
/**
 * Emits the empty FORM containers the frontend script fills in.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Frontend;
use Blakol\Configurator\Domain\Form;
use Blakol\Configurator\Settings\SettingsRepository;
defined( 'ABSPATH' ) || exit;
final class ProductPage {
	private const HOOK_PRIORITY = 20;
	private FormsForProductResolver $resolver;
	private SettingsRepository $settings;
	public function __construct( FormsForProductResolver $resolver, SettingsRepository $settings ) {
		$this->resolver = $resolver;
		$this->settings = $settings;
	}
	public function register(): void {
		add_action(
			'woocommerce_before_add_to_cart_button',
			[ $this, 'render_form_roots' ],
			self::HOOK_PRIORITY
		);
		add_action(
			'woocommerce_after_add_to_cart_form',
			[ $this, 'maybe_render_credit' ],
			self::HOOK_PRIORITY
		);
		add_filter(
			'woocommerce_product_single_add_to_cart_text',
			[ $this, 'filter_add_to_cart_text' ],
			10,
			2
		);
	}
	public function render_form_roots(): void {
		$product_id = $this->current_product_id();
		if ( $product_id <= 0 ) {
			return;
		}
		$forms = $this->resolver->resolve( $product_id );
		if ( empty( $forms ) ) {
			return;
		}
		wp_nonce_field( CartIntegration::NONCE_ACTION, CartIntegration::NONCE_FIELD, false );
		foreach ( $forms as $form ) {
			$this->render_root( $form, $product_id );
		}
	}
	private function render_root( Form $form, int $product_id ): void {
		$form_id = (int) $form->id();
		printf(
			'<div class="blakol-cfw-form-root" data-form-id="%d" data-form-uuid="%s" data-product-id="%d"></div>',
			(int) $form_id,
			esc_attr( $form->uuid() ),
			(int) $product_id
		);
	}
	public function filter_add_to_cart_text( $text, $product ): string {
		$product_id = $product instanceof \WC_Product ? (int) $product->get_id() : 0;
		if ( $product_id <= 0 ) {
			return (string) $text;
		}
		$forms = $this->resolver->resolve( $product_id );
		foreach ( $forms as $form ) {
			$settings = $form->settings();
			if ( ! isset( $settings['add_to_cart_label'] ) || ! is_string( $settings['add_to_cart_label'] ) ) {
				continue;
			}
			$label = trim( $settings['add_to_cart_label'] );
			if ( '' !== $label ) {
				return $label;
			}
		}
		return (string) $text;
	}
	public function maybe_render_credit(): void {
		if ( ! $this->settings->show_credit() ) {
			return;
		}
		$product_id = $this->current_product_id();
		if ( $product_id <= 0 ) {
			return;
		}
		$forms = $this->resolver->resolve( $product_id );
		if ( empty( $forms ) ) {
			return;
		}
		printf(
			'<a class="blakol-cfw-credit" href="%1$s" target="_blank" rel="noopener nofollow" style="display:inline-block;margin-top:0.5em;font-size:0.8em;color:#6b7280;text-decoration:none;">%2$s</a>',
			esc_url( 'https://blakol.eu?utm_source=plugin_credit' ),
			esc_html__( 'Powered by Blakol', 'blakol-configurator' )
		);
	}
	private function current_product_id(): int {
		if ( ! function_exists( 'is_product' ) || ! is_product() ) {
			return 0;
		}
		$id = (int) get_the_ID();
		return $id > 0 ? $id : 0;
	}
}
