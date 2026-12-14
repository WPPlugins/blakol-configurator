<?php
/**
 * Sends shoppers to the product page when a listed product has a FORM.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Frontend;
use Blakol\Configurator\Domain\Form;
use WC_Product;
defined( 'ABSPATH' ) || exit;
final class ShopListButton {
	private const OPTIONS = 'options';
	private const CUSTOM = 'custom';
	private FormsForProductResolver $resolver;
	private array $memo = [];
	private array $forms = [];
	public function __construct( FormsForProductResolver $resolver ) {
		$this->resolver = $resolver;
	}
	public function register(): void {
		add_filter( 'woocommerce_product_supports', [ $this, 'filter_supports' ], 10, 3 );
		add_filter( 'woocommerce_product_add_to_cart_url', [ $this, 'filter_url' ], 10, 2 );
		add_filter( 'woocommerce_product_add_to_cart_text', [ $this, 'filter_text' ], 10, 2 );
		add_filter( 'woocommerce_product_add_to_cart_description', [ $this, 'filter_description' ], 10, 2 );
		add_filter( 'render_block_woocommerce/product-button', [ $this, 'steady_block_label' ], 20, 3 );
	}
	public function steady_block_label( $content, $parsed = [], $instance = null ): string {
		unset( $parsed );
		$content = (string) $content;
		$context = $instance instanceof \WP_Block ? $instance->context : [];
		if ( empty( $context['woocommerce/isDescendantOfAddToCartWithOptions'] ) || empty( $context['postId'] ) ) {
			return $content;
		}
		$product = wc_get_product( (int) $context['postId'] );
		if ( ! $product instanceof WC_Product ) {
			return $content;
		}
		$id = $product->is_type( 'variation' ) ? (int) $product->get_parent_id() : (int) $product->get_id();
		if ( ! $this->resolver->might_apply( $id ) || empty( $this->resolver->resolve( $id ) ) ) {
			return $content;
		}
		$label = esc_html( $product->single_add_to_cart_text() );
		$content = (string) preg_replace(
			'/(<button\b[^>]*single_add_to_cart_button[^>]*?)\s+aria-label="[^"]*"/',
			'$1',
			$content,
			1
		);
		return (string) preg_replace_callback(
			'/(<span\b[^>]*?)\s+data-wp-text="state\.addToCartText"([^>]*>).*?(<\/span>)/s',
			static function ( array $m ) use ( $label ): string {
				return $m[1] . $m[2] . $label . $m[3];
			},
			$content,
			1
		);
	}
	public function filter_supports( $supports, $feature, $product ): bool {
		if ( 'ajax_add_to_cart' === $feature && '' !== $this->mode( $product ) ) {
			return false;
		}
		return (bool) $supports;
	}
	public function filter_url( $url, $product ): string {
		if ( '' !== $this->mode( $product ) ) {
			return (string) $product->get_permalink();
		}
		return (string) $url;
	}
	public function filter_text( $text, $product ): string {
		$mode = $this->mode( $product );
		if ( self::CUSTOM === $mode && $product instanceof WC_Product ) {
			return $this->custom_words( $product )['text'] ?? (string) $text;
		}
		if ( self::OPTIONS === $mode ) {
			// phpcs:ignore WordPress.WP.I18n.TextDomainMismatch -- deliberately WooCommerce's string.
			return __( 'Select options', 'woocommerce' );
		}
		return (string) $text;
	}
	public function filter_description( $description, $product ): string {
		$mode = $this->mode( $product );
		if ( self::CUSTOM === $mode && $product instanceof WC_Product ) {
			return $this->custom_words( $product )['label'] ?? (string) $description;
		}
		if ( self::OPTIONS === $mode ) {
			// phpcs:disable WordPress.WP.I18n.TextDomainMismatch -- deliberately WooCommerce's string.
			$label = sprintf(
				/* translators: %s: Product name */
				__( 'Select options for &ldquo;%s&rdquo;', 'woocommerce' ),
				wp_strip_all_tags( $product->get_name() )
			);
			// phpcs:enable WordPress.WP.I18n.TextDomainMismatch
			return $label;
		}
		return (string) $description;
	}
	private function mode( $product ): string {
		if ( ! $product instanceof WC_Product || $product->is_type( 'external' ) ) {
			return '';
		}
		$id = $product->is_type( 'variation' ) ? (int) $product->get_parent_id() : (int) $product->get_id();
		if ( isset( $this->memo[ $id ] ) ) {
			return $this->memo[ $id ];
		}
		if ( is_singular( 'product' ) && (int) get_queried_object_id() === $id ) {
			$this->memo[ $id ] = '';
			return '';
		}
		$mode = '';
		if ( $product->is_purchasable() && $product->is_in_stock() && $this->resolver->might_apply( $id ) ) {
			$forms = $this->resolver->resolve( $id );
			if ( ! empty( $forms ) ) {
				$this->forms[ $id ] = $forms;
				if ( null !== $this->custom_words( $product ) ) {
					$mode = self::CUSTOM;
				} elseif ( ! $product->is_type( [ 'variable', 'grouped', 'variable-subscription' ] ) ) {
					$mode = self::OPTIONS;
				}
			}
		}
		$this->memo[ $id ] = $mode;
		return $mode;
	}
	private function custom_words( WC_Product $product ): ?array {
		$id = $product->is_type( 'variation' ) ? (int) $product->get_parent_id() : (int) $product->get_id();
		$words = apply_filters( 'blakol_cfw_shop_list_button', null, $this->forms[ $id ] ?? [], $product );
		if ( ! is_array( $words ) || ! isset( $words['text'], $words['label'] ) ) {
			return null;
		}
		return [
			'text'  => (string) $words['text'],
			'label' => (string) $words['label'],
		];
	}
}
