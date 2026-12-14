<?php
/**
 * The cart's "Customized" badge and read-only "View details" window.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Frontend;
use Blakol\Configurator\Compatibility\TranslatePress;
use Blakol\Configurator\Database\Repository\ConfigurationRepository;
use Blakol\Configurator\Database\Repository\FieldRepository;
use Blakol\Configurator\Database\Repository\FormRepository;
use Blakol\Configurator\FieldTypes\Registry as FieldTypeRegistry;
use Blakol\Configurator\Helpers\Assets;
use Blakol\Configurator\Helpers\CurrencyConverter;
use Blakol\Configurator\Pricing\Engine as PricingEngine;
use Blakol\Configurator\Settings\SettingsRepository;
defined( 'ABSPATH' ) || exit;
final class CartViewer {
	public const SCRIPT_HANDLE = 'blakol-cfw-cart-view';
	public const STYLE_HANDLE = 'blakol-cfw-cart-view';
	private const ITEM_DATA_PRIORITY = 20;
	private string $plugin_file;
	private FormRepository $forms;
	private FieldRepository $fields;
	private ConfigurationRepository $configurations;
	private FieldTypeRegistry $field_types;
	private PricingEngine $pricing;
	private ActiveFields $active;
	private SettingsRepository $settings;
	private array $rendered_keys = array();
	public function __construct(
		string $plugin_file,
		FormRepository $forms,
		FieldRepository $fields,
		ConfigurationRepository $configurations,
		FieldTypeRegistry $field_types,
		PricingEngine $pricing,
		SettingsRepository $settings,
		ActiveFields $active
	) {
		$this->plugin_file    = $plugin_file;
		$this->forms          = $forms;
		$this->fields         = $fields;
		$this->configurations = $configurations;
		$this->field_types    = $field_types;
		$this->pricing        = $pricing;
		$this->settings       = $settings;
		$this->active         = $active;
	}
	public function register(): void {
		add_filter( 'woocommerce_get_item_data', [ $this, 'inject_marker' ], self::ITEM_DATA_PRIORITY, 2 );
		add_action( 'woocommerce_after_cart_item_name', [ $this, 'render_badge_after_name' ], 10, 2 );
		add_action( 'wp_enqueue_scripts', [ $this, 'maybe_enqueue_assets' ] );
	}
	private function view_payload_json( $cart_item ): ?string {
		$context = $this->context_for_cart_item( $cart_item );
		if ( null === $context ) {
			return null;
		}
		$uuid          = $context['uuid'];
		$configuration = $context['configuration'];
		$form          = $context['form'];
		$form_id       = $configuration->form_id();
		$fields = $this->fields->find_runtime_fields( $form_id );
		if ( empty( $fields ) ) {
			return null;
		}
		$values = $configuration->values_data();
		$line_context = ActiveFields::context_for_cart_item( is_array( $cart_item ) ? $cart_item : array() );
		$visible      = $this->active->resolve( (int) $form_id, $fields, $values, $line_context );
		$visible_keys = array();
		foreach ( $visible as $vf ) {
			$visible_keys[ $vf->field_key() ] = true;
		}
		$selections = array();
		foreach ( $fields as $field ) {
			$type = $this->field_types->get( $field->field_type() );
			if ( null === $type ) {
				continue;
			}
			if ( ! isset( $visible_keys[ $field->field_key() ] ) ) {
				continue;
			}
			if ( ! $field->show_in_cart() ) {
				continue;
			}
			$raw  = $values[ $field->field_key() ] ?? null;
			$text = $type->cart_display( $raw, $field );
			if ( '' === $text ) {
				continue;
			}
			$name = $field->label();
			if ( null === $name || '' === $name ) {
				$name = $field->field_key();
			}
			$selection = array(
				'label'    => (string) $name,
				'display'  => (string) $text,
				'verbatim' => in_array( $field->field_type(), array( 'text', 'textarea' ), true ),
			);
			$table = $type->cart_table( $raw, $field );
			if ( null !== $table ) {
				$selection['table'] = $table;
			}
			$selections[] = $selection;
		}
		if ( empty( $selections ) ) {
			return null;
		}
		$pricing_payload = null;
		$product         = isset( $cart_item['data'] ) && $cart_item['data'] instanceof \WC_Product
			? $cart_item['data']
			: null;
		if ( null !== $product ) {
			$base   = $this->line_base_price( $cart_item );
			$priced = $this->pricing->calculate(
				$visible,
				$values,
				$base,
				1,
				array(
					'lineQuantity' => max( 1, isset( $cart_item['quantity'] ) ? (int) $cart_item['quantity'] : 1 ),
					'userRole'     => isset( $line_context['user_role'] ) ? (string) $line_context['user_role'] : '',
					'currencyRate' => CurrencyConverter::current_rate(),
				)
			);
			if ( ! empty( $priced['breakdown'] ) && is_array( $priced['breakdown'] ) ) {
				$pricing_payload = array(
					'base'           => $base,
					'total'          => isset( $priced['totalPrice'] ) ? (float) $priced['totalPrice'] : 0.0,
					'currency'       => function_exists( 'get_woocommerce_currency_symbol' )
						? html_entity_decode( get_woocommerce_currency_symbol(), ENT_QUOTES, 'UTF-8' )
						: '',
					'currencyFormat' => \Blakol\Configurator\Helpers\CurrencyFormat::params(),
					'breakdown'      => array_values( $priced['breakdown'] ),
				);
			}
		}
		$payload = array(
			'uuid'       => $uuid,
			'formId'     => (int) $form_id,
			'showBadge'  => $this->show_badge( $form, $configuration, $cart_item ),
			'selections' => $selections,
			'pricing'    => $pricing_payload,
			'labels'     => array(
				'badge'      => __( 'Customized', 'blakol-configurator' ),
				'badgeHtml'  => $this->resolve_badge_html( $form, $configuration, $cart_item ),
				'view'       => __( 'View details', 'blakol-configurator' ),
				'title'      => __( 'Customization details', 'blakol-configurator' ),
				'close'      => __( 'Close', 'blakol-configurator' ),
				'pricing'    => __( 'Price breakdown', 'blakol-configurator' ),
				'base'       => __( 'Base price', 'blakol-configurator' ),
				'total'      => __( 'Total', 'blakol-configurator' ),
				'selections' => __( 'Your selections', 'blakol-configurator' ),
			),
		);
		$json = wp_json_encode( TranslatePress::clean( $payload ) );
		if ( false === $json ) {
			return null;
		}
		return $json;
	}
	public function inject_marker( $item_data, $cart_item ): array {
		if ( ! is_array( $item_data ) ) {
			$item_data = array();
		}
		$json = $this->view_payload_json( $cart_item );
		if ( null === $json ) {
			return $item_data;
		}
		$key         = isset( $cart_item['key'] ) ? (string) $cart_item['key'] : '';
		$on_badge    = '' !== $key && isset( $this->rendered_keys[ $key ] );
		$marker_html = $on_badge
			? '<span class="blakol-cfw-cart-view-marker" data-blakol-cfw-cart-view="" data-blakol-cfw-payload-on-badge="1" aria-hidden="true"></span>'
			: sprintf(
				'<span class="blakol-cfw-cart-view-marker" data-blakol-cfw-cart-view="%s" aria-hidden="true"></span>',
				esc_attr( $json )
			);
		$item_data[] = array(
			'key'     => '',
			'name'    => '',
			'value'   => '',
			'display' => $marker_html,
		);
		return $item_data;
	}
	private function resolve_badge_html( $form, $configuration, array $cart_item ): string {
		$settings = $form->settings();
		$per_form = isset( $settings['cart_badge_html'] ) && is_scalar( $settings['cart_badge_html'] )
			? trim( (string) $settings['cart_badge_html'] )
			: '';
		$html = '' !== $per_form
			? $per_form
			: (string) $this->settings->get( 'default_cart_badge_html' );
		$html = '' === trim( $html ) ? '' : wp_kses_post( $html );
		$filtered = apply_filters( 'blakol_cfw_cart_badge_html', $html, $form, $configuration, $cart_item );
		if ( ! is_string( $filtered ) ) {
			return $html;
		}
		return '' === trim( $filtered ) ? '' : wp_kses_post( $filtered );
	}
	private function show_badge( $form, $configuration, array $cart_item ): bool {
		return (bool) apply_filters( 'blakol_cfw_show_cart_badge', true, $form, $configuration, $cart_item );
	}
	public function render_badge_after_name( $cart_item, $cart_item_key ): void {
		if ( ! is_array( $cart_item ) ) {
			return;
		}
		if ( ! (bool) $this->settings->get( 'cart_details_in_cart' ) ) {
			return;
		}
		$key = (string) $cart_item_key;
		if ( isset( $this->rendered_keys[ $key ] ) ) {
			return;
		}
		$context = $this->context_for_cart_item( $cart_item );
		if ( null === $context ) {
			return;
		}
		$this->rendered_keys[ $key ] = true;
		$show_badge = $this->show_badge( $context['form'], $context['configuration'], $cart_item );
		$badge_html = $show_badge
			? $this->resolve_badge_html( $context['form'], $context['configuration'], $cart_item )
			: '';
		$badge_attr = '' !== $badge_html
			? ' blakol-cfw-cart-view__badge--custom'
			: '';
		$payload_json = $this->view_payload_json( $cart_item );
		$has_details = null !== $payload_json;
		$inline = 'inline' === $this->summary_config()['display'];
		if ( $show_badge && $inline ) {
			$this->render_badge( $badge_html, $badge_attr, true );
		}
		echo '<span class="blakol-cfw-cart-view" data-uuid="' . esc_attr( (string) $context['uuid'] )
			. '" data-form-id="' . esc_attr( (string) (int) $context['form']->id() )
			. '" data-blakol-cfw-cart-ssr="1"';
		if ( $inline && $has_details ) {
			echo ' data-blakol-cfw-cart-placing="1"';
		}
		if ( null !== $payload_json ) {
			echo ' data-blakol-cfw-cart-view="' . esc_attr( $payload_json ) . '"';
		}
		echo '>';
		if ( $show_badge && ! $inline ) {
			$this->render_badge( $badge_html, $badge_attr, false );
		}
		if ( $has_details ) {
			$this->render_trigger( (string) $context['uuid'] );
		}
		echo '</span>';
	}
	private function render_badge( string $badge_html, string $badge_attr, bool $own_line ): void {
		$classes = 'blakol-cfw-cart-view__badge' . $badge_attr;
		if ( $own_line ) {
			$classes .= ' blakol-cfw-cart-view__badge--line';
		}
		echo '<span class="' . esc_attr( $classes ) . '">';
		if ( '' !== $badge_html ) {
			echo wp_kses_post( $badge_html );
		} else {
			echo esc_html__( 'Customized', 'blakol-configurator' );
		}
		echo '</span>';
	}
	private function render_trigger( string $uuid ): void {
		$summary = $this->summary_config();
		$inline  = 'inline' === $summary['display'];
		$classes = 'blakol-cfw-cart-view__trigger';
		if ( $inline ) {
			$classes .= ' blakol-cfw-cart-view__trigger--disclosure';
		}
		if ( '' !== $summary['toggleHtml'] ) {
			$classes .= ' blakol-cfw-cart-view__trigger--custom';
		}
		echo '<button type="button" class="' . esc_attr( $classes ) . '"';
		if ( $inline ) {
			echo ' aria-expanded="false" aria-controls="' . esc_attr( self::panel_id( $uuid ) ) . '"';
		}
		echo '>';
		if ( '' !== $summary['toggleHtml'] ) {
			echo wp_kses_post( $summary['toggleHtml'] );
		} else {
			echo esc_html( $inline ? $summary['labels']['toggle'] : $summary['labels']['view'] );
		}
		echo '</button>';
	}
	private static function panel_id( string $uuid ): string {
		return 'blakol-cfw-cart-summary-' . $uuid;
	}
	private function summary_config(): array {
		$display = (string) $this->settings->get( 'cart_summary_display' );
		$toggle  = (string) $this->settings->get( 'cart_summary_toggle_html' );
		$title   = (string) $this->settings->get( 'cart_summary_title_html' );
		return array(
			'display'       => 'inline' === $display ? 'inline' : 'modal',
			'columns'       => '2' === (string) $this->settings->get( 'cart_summary_columns' ) ? 2 : 1,
			'labelPosition' => 'above' === (string) $this->settings->get( 'cart_summary_label_position' ) ? 'above' : 'beside',
			'showPrices'    => (bool) $this->settings->get( 'cart_summary_show_prices' ),
			'toggleHtml'    => '' === trim( $toggle ) ? '' : wp_kses_post( $toggle ),
			'titleHtml'     => '' === trim( $title ) ? '' : wp_kses_post( $title ),
			'labels'        => array(
				'view'       => __( 'View details', 'blakol-configurator' ),
				'toggle'     => __( 'Show build details', 'blakol-configurator' ),
				'toggleOpen' => __( 'Hide build details', 'blakol-configurator' ),
				'title'      => __( 'Your build', 'blakol-configurator' ),
			),
		);
	}
	private function line_base_price( array $cart_item ): float {
		$id = ! empty( $cart_item['variation_id'] )
			? (int) $cart_item['variation_id']
			: (int) ( $cart_item['product_id'] ?? 0 );
		$product = $id > 0 && function_exists( 'wc_get_product' ) ? wc_get_product( $id ) : null;
		if ( ! $product instanceof \WC_Product ) {
			return 0.0;
		}
		$price = $product->get_price();
		return '' === $price || null === $price ? 0.0 : (float) $price;
	}
	private function context_for_cart_item( array $cart_item ): ?array {
		if ( empty( $cart_item[ CartIntegration::CART_META_UUID ] ) ) {
			return null;
		}
		$uuid          = (string) $cart_item[ CartIntegration::CART_META_UUID ];
		$configuration = $this->configurations->find_by_uuid( $uuid );
		if ( null === $configuration ) {
			return null;
		}
		$form = $this->forms->find( $configuration->form_id() );
		if ( null === $form ) {
			return null;
		}
		return array(
			'uuid'          => $uuid,
			'configuration' => $configuration,
			'form'          => $form,
		);
	}
	public function maybe_enqueue_assets(): void {
		if ( ! $this->is_cart_or_checkout_context() ) {
			return;
		}
		wp_enqueue_script(
			self::SCRIPT_HANDLE,
			Assets::built_url( $this->plugin_file, 'assets/frontend/build/cart-view', 'js' ),
			Assets::deps( $this->plugin_file, 'assets/frontend/build/cart-view' ),
			null, // phpcs:ignore WordPress.WP.EnqueuedResourceParameters.MissingVersion -- the version is in the file name (Helpers\Assets).
			true
		);
		$this->inline_boot_payload();
		wp_enqueue_style(
			self::STYLE_HANDLE,
			Assets::built_url( $this->plugin_file, 'assets/frontend/build/cart-view', 'css' ),
			array(),
			null // phpcs:ignore WordPress.WP.EnqueuedResourceParameters.MissingVersion -- the version is in the file name (Helpers\Assets).
		);
		wp_style_add_data( self::STYLE_HANDLE, 'rtl', 'replace' );
		wp_enqueue_style(
			ScriptLoader::NOTICE_STYLE_HANDLE,
			Assets::built_url( $this->plugin_file, 'assets/frontend/build/notice', 'css' ),
			array(),
			null // phpcs:ignore WordPress.WP.EnqueuedResourceParameters.MissingVersion -- the version is in the file name (Helpers\Assets).
		);
		wp_style_add_data( ScriptLoader::NOTICE_STYLE_HANDLE, 'rtl', 'replace' );
	}
	private function inline_boot_payload(): void {
		$is_checkout = function_exists( 'is_checkout' ) && is_checkout();
		$show        = $is_checkout
			? (bool) $this->settings->get( 'cart_details_in_checkout' )
			: (bool) $this->settings->get( 'cart_details_in_cart' );
		$payload = array(
			'surface'     => $is_checkout ? 'checkout' : 'cart',
			'showDetails' => $show,
			'summary'     => $this->summary_config(),
		);
		$encoded = wp_json_encode( TranslatePress::clean( $payload ) );
		if ( false === $encoded ) {
			$encoded = '{}';
		}
		wp_add_inline_script(
			self::SCRIPT_HANDLE,
			sprintf( 'window.blakolCfwCartView = %s;', $encoded ),
			'before'
		);
	}
	private function is_cart_or_checkout_context(): bool {
		if ( ! function_exists( 'is_cart' ) || ! function_exists( 'is_checkout' ) ) {
			return false;
		}
		return is_cart() || is_checkout();
	}
}
