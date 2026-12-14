<?php
/**
 * Connects FORM submissions to the WooCommerce cart, checkout and orders.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Frontend;
use Blakol\Configurator\ConditionalLogic\Engine as ConditionalLogicEngine;
use Blakol\Configurator\Database\Repository\ConfigurationRepository;
use Blakol\Configurator\Database\Repository\FieldRepository;
use Blakol\Configurator\Database\Repository\FormRepository;
use Blakol\Configurator\Domain\Configuration;
use Blakol\Configurator\Domain\Field;
use Blakol\Configurator\Domain\Form;
use Blakol\Configurator\FieldTypes\Registry as FieldTypeRegistry;
use Blakol\Configurator\Helpers\CurrencyConverter;
use Blakol\Configurator\Helpers\ProductAttributes;
use Blakol\Configurator\Pricing\Engine as PricingEngine;
use WC_Order;
use WC_Order_Item_Product;
use WP_Error;
defined( 'ABSPATH' ) || exit;
final class CartIntegration {
	public const CART_META_UUID = '_blakol_cfw_config_uuid';
	public const CART_META_FORM_ID = '_blakol_cfw_form_id';
	public const CART_META_UNIT_PRICE = '_blakol_cfw_unit_price';
	public const ORDER_META_OWNER_ONLY = '_blakol_cfw_owner_';
	public const ORDER_META_TABLES = '_blakol_cfw_answer_tables';
	public const ORDER_META_FILES = '_blakol_cfw_answer_files';
	public const ORDER_META_IMAGES = '_blakol_cfw_answer_images';
	public const CART_ROW_TAG = '<span class="blakol-cfw-cart-row" aria-hidden="true"></span>';
	public const NONCE_ACTION = 'blakol_cfw_add_to_cart';
	public const NONCE_FIELD = 'blakol_cfw_nonce';
	public static function order_meta_key( string $label, bool $show_to_customer ): string {
		return $show_to_customer ? $label : self::ORDER_META_OWNER_ONLY . $label;
	}
	public static function owner_only_label( string $meta_key ): ?string {
		$prefix = self::ORDER_META_OWNER_ONLY;
		if ( 0 !== strpos( $meta_key, $prefix ) ) {
			return null;
		}
		return substr( $meta_key, strlen( $prefix ) );
	}
	private FormRepository $forms;
	private FieldRepository $fields;
	private ConfigurationRepository $configurations;
	private FieldTypeRegistry $field_types;
	private FormsForProductResolver $resolver;
	private ConditionalLogicEngine $conditions;
	private ?array $condition_context = null;
	private int $current_variation_id = 0;
	private array $current_variation_attributes = [];
	private int $current_product_id = 0;
	private PricingEngine $pricing;
	private ActiveFields $active;
	private ?array $cached_post_values = null;
	private bool $configuration_refused = false;
	public function __construct(
		FormRepository $forms,
		FieldRepository $fields,
		ConfigurationRepository $configurations,
		FieldTypeRegistry $field_types,
		FormsForProductResolver $resolver,
		ConditionalLogicEngine $conditions,
		PricingEngine $pricing,
		ActiveFields $active
	) {
		$this->forms          = $forms;
		$this->fields         = $fields;
		$this->configurations = $configurations;
		$this->field_types    = $field_types;
		$this->resolver       = $resolver;
		$this->conditions     = $conditions;
		$this->pricing        = $pricing;
		$this->active         = $active;
	}
	public function register(): void {
		add_filter( 'woocommerce_add_to_cart_validation', [ $this, 'validate_cart_form' ], 10, 4 );
		add_filter( 'woocommerce_add_cart_item_data', [ $this, 'attach_cart_item_data' ], 10, 3 );
		add_action( 'woocommerce_add_to_cart', [ $this, 'record_cart_item_key' ], 10, 6 );
		add_filter( 'woocommerce_get_item_data', [ $this, 'display_cart_item_data' ], 10, 2 );
		add_action( 'woocommerce_checkout_create_order_line_item', [ $this, 'copy_to_order_item' ], 10, 4 );
		add_action( 'woocommerce_before_calculate_totals', [ $this, 'apply_cart_item_price' ], 20, 1 );
		add_filter( 'woocommerce_cart_item_price', [ $this, 'display_configured_unit_price' ], 10, 2 );
		add_filter( 'woocommerce_cart_item_subtotal', [ $this, 'display_configured_line_subtotal' ], 10, 2 );
	}
	public function validate_cart_form( $passed, $product_id, $quantity, $variation_id = 0 ): bool {
		$this->current_variation_id         = (int) $variation_id;
		$this->current_product_id           = (int) $product_id;
		$this->current_variation_attributes = $this->posted_variation_attributes();
		unset( $quantity, $variation_id );
		if ( ! $passed ) {
			return false;
		}
		$submissions = $this->current_post_values();
		if ( $this->configuration_refused ) {
			wc_add_notice(
				esc_html__( 'This page has expired. Please reload it, choose the options again and add the product to the cart.', 'blakol-configurator' ),
				'error'
			);
			return false;
		}
		$assigned_form_ids = $this->assigned_form_ids( (int) $product_id );
		$refusal = (string) apply_filters( 'blakol_cfw_add_to_cart_refusal', '', $assigned_form_ids, array_keys( $submissions ), (int) $product_id );
		if ( '' !== $refusal ) {
			wc_add_notice( esc_html( $refusal ), 'error' );
			return false;
		}
		foreach ( $assigned_form_ids as $assigned_id ) {
			if ( isset( $submissions[ $assigned_id ] ) ) {
				continue;
			}
			$form   = $this->forms->find( (int) $assigned_id );
			$fields = null === $form ? [] : $this->fields->find_runtime_fields( $form->id() );
			if ( null === $form || empty( $fields ) ) {
				continue;
			}
			if ( $this->validate_values( $form, $fields, [] )->has_errors() ) {
				wc_add_notice(
					esc_html__( 'Please choose this product’s options on its page before adding it to the cart.', 'blakol-configurator' ),
					'error'
				);
				return false;
			}
		}
		if ( empty( $submissions ) ) {
			return true;
		}
		foreach ( $submissions as $form_id => $raw_values ) {
			if ( ! in_array( $form_id, $assigned_form_ids, true ) ) {
				continue;
			}
			$form   = $this->forms->find( $form_id );
			$fields = null === $form ? [] : $this->fields->find_runtime_fields( $form->id() );
			if ( null === $form || empty( $fields ) ) {
				continue;
			}
			$errors = $this->validate_values( $form, $fields, $raw_values );
			if ( $errors->has_errors() ) {
				foreach ( $errors->get_error_messages() as $message ) {
					wc_add_notice( $message, 'error' );
				}
				return false;
			}
		}
		return true;
	}
	public function attach_cart_item_data( $cart_item_data, $product_id, $variation_id ) {
		$this->current_variation_id         = (int) $variation_id;
		$this->current_product_id           = (int) $product_id;
		$this->current_variation_attributes = $this->posted_variation_attributes();
		unset( $variation_id );
		$submissions = $this->current_post_values();
		if ( empty( $submissions ) ) {
			return $cart_item_data;
		}
		$assigned_form_ids = $this->assigned_form_ids( (int) $product_id );
		foreach ( $submissions as $form_id => $raw_values ) {
			if ( ! in_array( $form_id, $assigned_form_ids, true ) ) {
				continue;
			}
			$form   = $this->forms->find( $form_id );
			$fields = null === $form ? [] : $this->fields->find_runtime_fields( $form->id() );
			if ( null === $form || empty( $fields ) ) {
				continue;
			}
			$sanitised = $this->sanitize_values( $fields, $raw_values );
			$current_user_id = (int) get_current_user_id();
			$configuration   = Configuration::create(
				$form_id,
				(int) $product_id,
				$current_user_id > 0 ? $current_user_id : null
			)->with_values_data( $sanitised );
			$visible = $this->conditions->visible_fields( $fields, $sanitised, $this->condition_context() );
			$visible = $this->drop_inactive_branch(
				$visible,
				$this->graph_inactive_keys( (int) $form_id, $fields, $sanitised )
			);
			$priced  = $this->pricing->calculate(
				$visible,
				$sanitised,
				$this->product_base_price( (int) $product_id, $this->current_variation_id ),
				1,
				$this->pricing_context( 1 )
			);
			$configuration = $configuration
				->with_calculated_price( (float) $priced['totalPrice'] )
				->with_price_breakdown( $priced['breakdown'] );
			$config_id = $this->configurations->save( $configuration );
			$saved     = $this->configurations->find( $config_id );
			if ( null === $saved ) {
				continue;
			}
			$cart_item_data[ self::CART_META_UUID ]    = $saved->uuid();
			$cart_item_data[ self::CART_META_FORM_ID ] = (int) $form_id;
			break;
		}
		return $cart_item_data;
	}
	public function record_cart_item_key(
		$cart_item_key,
		$product_id,
		$quantity,
		$variation_id,
		$variation,
		$cart_item_data
	): void {
		unset( $product_id, $quantity, $variation_id, $variation );
		if ( empty( $cart_item_data[ self::CART_META_UUID ] ) ) {
			return;
		}
		$uuid          = (string) $cart_item_data[ self::CART_META_UUID ];
		$configuration = $this->configurations->find_by_uuid( $uuid );
		if ( null === $configuration || null === $configuration->id() ) {
			return;
		}
		$this->configurations->attach_to_cart_item( $configuration->id(), (string) $cart_item_key );
		$cart_item                  = is_array( $cart_item_data ) ? $cart_item_data : [];
		$cart_item['cart_item_key'] = (string) $cart_item_key;
		do_action( 'blakol_cfw_cart_added', $cart_item, $configuration );
	}
	public function display_cart_item_data( $item_data, $cart_item ) {
		if ( empty( $cart_item[ self::CART_META_UUID ] ) ) {
			return $item_data;
		}
		$uuid          = (string) $cart_item[ self::CART_META_UUID ];
		$configuration = $this->configurations->find_by_uuid( $uuid );
		if ( null === $configuration ) {
			return $item_data;
		}
		$fields = $this->fields->find_runtime_fields( $configuration->form_id() );
		if ( empty( $fields ) ) {
			return $item_data;
		}
		$values = $configuration->values_data();
		$visible_keys = [];
		$line_context = ActiveFields::context_for_cart_item( is_array( $cart_item ) ? $cart_item : [] );
		foreach ( $this->active->resolve( $configuration->form_id(), $fields, $values, $line_context ) as $vf ) {
			$visible_keys[ $vf->field_key() ] = true;
		}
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
			$item_data[] = [
				'key'     => $name,
				'value'   => $text,
				'display' => $text . self::CART_ROW_TAG,
			];
		}
		return $item_data;
	}
	public function copy_to_order_item( $item, $cart_item_key, $values, $order ): void {
		unset( $cart_item_key, $order );
		if ( empty( $values[ self::CART_META_UUID ] ) ) {
			return;
		}
		$uuid          = (string) $values[ self::CART_META_UUID ];
		$configuration = $this->configurations->find_by_uuid( $uuid );
		if ( null === $configuration ) {
			return;
		}
		$this->current_product_id           = isset( $values['product_id'] )
			? (int) $values['product_id']
			: (int) $item->get_product_id();
		$this->current_variation_id         = isset( $values['variation_id'] ) ? (int) $values['variation_id'] : 0;
		$this->current_variation_attributes = $this->cart_item_variation_attributes( $values );
		$this->condition_context            = null;
		$fields = $this->fields->find_runtime_fields( $configuration->form_id() );
		$item->update_meta_data( self::CART_META_UUID, $uuid );
		$item->update_meta_data( self::CART_META_FORM_ID, (string) $configuration->form_id() );
		$config_values = $configuration->values_data();
		$product_id    = (int) $item->get_product_id();
		$line_quantity = isset( $values['quantity'] ) ? (int) $values['quantity'] : 1;
		$inactive       = $this->graph_inactive_keys( $configuration->form_id(), $fields, $config_values );
		$visible_fields = $this->drop_inactive_branch(
			$this->conditions->visible_fields( $fields, $config_values, $this->condition_context() ),
			$inactive
		);
		$priced         = $this->pricing->calculate(
			$visible_fields,
			$config_values,
			$this->product_base_price( $product_id, $this->current_variation_id ),
			1,
			$this->pricing_context( $line_quantity )
		);
		$contributions  = [];
		foreach ( $priced['breakdown'] as $row ) {
			if ( isset( $row['fieldKey'] ) ) {
				$contributions[ (string) $row['fieldKey'] ] = isset( $row['amount'] ) ? (float) $row['amount'] : 0.0;
			}
		}
		$configuration = $configuration
			->with_calculated_price( (float) $priced['totalPrice'] )
			->with_price_breakdown( $priced['breakdown'] );
		$this->configurations->save( $configuration );
		$visible_keys = [];
		foreach ( $visible_fields as $vf ) {
			$visible_keys[ $vf->field_key() ] = true;
		}
		$answer_tables = [];
		$answer_files  = [];
		$answer_images = [];
		foreach ( $fields as $field ) {
			$type = $this->field_types->get( $field->field_type() );
			if ( null === $type ) {
				continue;
			}
			if ( ! isset( $visible_keys[ $field->field_key() ] ) ) {
				continue;
			}
			$raw  = $config_values[ $field->field_key() ] ?? null;
			$text = $type->cart_display( $raw, $field );
			if ( '' === $text ) {
				continue;
			}
			$name = $field->label();
			if ( null === $name || '' === $name ) {
				$name = $field->field_key();
			}
			$contribution = $contributions[ $field->field_key() ] ?? 0.0;
			$sign         = $contribution < 0 ? "\u{2212}" : '+';
			$money_html   = function_exists( 'wc_price' ) ? wc_price( abs( $contribution ) ) : (string) abs( $contribution );
			$money_plain  = wp_strip_all_tags( html_entity_decode( $money_html, ENT_QUOTES | ENT_HTML5, 'UTF-8' ) );
			$text         = $text . ' (' . $sign . $money_plain . ')';
			$meta_key = self::order_meta_key( $name, $field->show_in_order() );
			$item->update_meta_data( $meta_key, $text );
			$table = $type->cart_table( $raw, $field );
			if ( null !== $table ) {
				$answer_tables[ $meta_key ] = [
					'text'  => $text,
					'price' => $sign . $money_plain,
					'table' => $table,
				];
			}
			$files = $type->order_files( $raw, $field );
			if ( [] !== $files ) {
				$answer_files[ $meta_key ] = [
					'text'  => $text,
					'price' => $sign . $money_plain,
					'files' => $files,
				];
			}
			if ( '' !== $type->order_image( $raw, $field ) ) {
				$answer_images[ $meta_key ] = [
					'text'  => $text,
					'field' => $field->field_key(),
				];
			}
		}
		if ( [] !== $answer_images ) {
			$item->update_meta_data( self::ORDER_META_IMAGES, $answer_images );
		}
		if ( [] !== $answer_tables ) {
			$item->update_meta_data( self::ORDER_META_TABLES, $answer_tables );
		}
		if ( [] !== $answer_files ) {
			$item->update_meta_data( self::ORDER_META_FILES, $answer_files );
		}
		add_action(
			'woocommerce_new_order_item',
			function ( $item_id, $new_item ) use ( $configuration ) {
				if ( $new_item->get_meta( self::CART_META_UUID ) === $configuration->uuid() ) {
					$config_id = $configuration->id();
					if ( null !== $config_id ) {
						$this->configurations->mark_ordered( $config_id, (int) $item_id );
					}
				}
			},
			10,
			2
		);
	}
	public function apply_cart_item_price( $cart ): void {
		if ( ! $cart instanceof \WC_Cart ) {
			return;
		}
		if ( did_action( 'woocommerce_before_calculate_totals' ) > 1 ) {
			return;
		}
		foreach ( $cart->get_cart() as $cart_key => $cart_item ) {
			if ( empty( $cart_item[ self::CART_META_UUID ] ) || empty( $cart_item['data'] ) ) {
				continue;
			}
			$uuid   = (string) $cart_item[ self::CART_META_UUID ];
			$config = $this->configurations->find_by_uuid( $uuid );
			if ( null === $config ) {
				continue;
			}
			$this->current_variation_id         = isset( $cart_item['variation_id'] ) ? (int) $cart_item['variation_id'] : 0;
			$this->current_product_id           = isset( $cart_item['product_id'] ) ? (int) $cart_item['product_id'] : 0;
			$this->current_variation_attributes = $this->cart_item_variation_attributes( $cart_item );
			$this->condition_context            = null;
			$form     = $this->forms->find( $config->form_id() );
			$base     = (float) $cart_item['data']->get_price();
			$new_unit = null;
			if ( null !== $form ) {
				$fields  = $this->fields->find_runtime_fields( $form->id() );
				$visible = $this->conditions->visible_fields(
					$fields,
					$config->values_data(),
					$this->condition_context()
				);
				$visible  = $this->drop_inactive_branch(
					$visible,
					$this->graph_inactive_keys(
						$form->id(),
						$fields,
						$config->values_data()
					)
				);
				$line_qty = isset( $cart_item['quantity'] ) ? (int) $cart_item['quantity'] : 1;
				$priced   = $this->pricing->calculate(
					$visible,
					$config->values_data(),
					$base,
					1,
					$this->pricing_context( $line_qty )
				);
				$new_unit = (float) $priced['totalPrice'];
				$new_unit = (float) apply_filters(
					'blakol_cfw_price_calculate',
					$new_unit,
					$config,
					$cart_item['data']
				);
			} elseif ( null !== $config->calculated_price() ) {
				$new_unit = (float) $config->calculated_price();
			}
			if ( null !== $new_unit && $new_unit >= 0.0 ) {
				$cart_item['data']->set_price( $new_unit );
				$cart->cart_contents[ $cart_key ][ self::CART_META_UNIT_PRICE ] = $new_unit;
			}
		}
	}
	public function display_configured_unit_price( $price_html, $cart_item ): string {
		$product = $this->product_at_configured_price( is_array( $cart_item ) ? $cart_item : [] );
		return null === $product ? (string) $price_html : WC()->cart->get_product_price( $product );
	}
	public function display_configured_line_subtotal( $subtotal_html, $cart_item ): string {
		$cart_item = is_array( $cart_item ) ? $cart_item : [];
		$product   = $this->product_at_configured_price( $cart_item );
		return null === $product
			? (string) $subtotal_html
			: WC()->cart->get_product_subtotal( $product, (int) ( $cart_item['quantity'] ?? 1 ) );
	}
	private function product_at_configured_price( array $cart_item ): ?\WC_Product {
		if ( ! function_exists( 'WC' ) || null === WC()->cart ) {
			return null;
		}
		$unit = self::stale_unit_price( $cart_item, did_action( 'woocommerce_before_calculate_totals' ) );
		if ( null === $unit ) {
			return null;
		}
		$product = clone $cart_item['data'];
		$product->set_price( $unit );
		return $product;
	}
	public static function stale_unit_price( array $cart_item, int $calculations ): ?float {
		if ( $calculations > 0
			|| empty( $cart_item[ self::CART_META_UUID ] )
			|| ! isset( $cart_item[ self::CART_META_UNIT_PRICE ] )
			|| ! is_numeric( $cart_item[ self::CART_META_UNIT_PRICE ] )
			|| ! ( ( $cart_item['data'] ?? null ) instanceof \WC_Product )
		) {
			return null;
		}
		$unit = (float) $cart_item[ self::CART_META_UNIT_PRICE ];
		if ( $unit < 0.0 || abs( (float) $cart_item['data']->get_price() - $unit ) < 0.00001 ) {
			return null;
		}
		return $unit;
	}
	private function condition_context(): array {
		if ( null !== $this->condition_context ) {
			return $this->condition_context;
		}
		$this->condition_context = ActiveFields::filtered_context(
			[
				'variation_id' => $this->current_variation_id,
				'attributes'   => array_merge(
					ProductAttributes::for_product( $this->current_product_id ),
					$this->current_variation_attributes
				),
			],
			$this->current_product_id
		);
		return $this->condition_context;
	}
	private function posted_variation_attributes(): array {
		if ( ! isset( $_POST[ self::NONCE_FIELD ] ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST[ self::NONCE_FIELD ] ) ), self::NONCE_ACTION ) ) {
			return [];
		}
		$attrs = [];
		foreach ( $_POST as $raw_key => $raw_value ) {
			if ( ! is_string( $raw_key ) || 0 !== strpos( $raw_key, 'attribute_' ) || is_array( $raw_value ) ) {
				continue;
			}
			$slug = sanitize_title( substr( $raw_key, strlen( 'attribute_' ) ) );
			if ( '' === $slug ) {
				continue;
			}
			$value          = sanitize_text_field( wp_unslash( (string) $raw_value ) );
			$attrs[ $slug ] = ProductAttributes::normalize_value( $value );
		}
		return $attrs;
	}
	private function cart_item_variation_attributes( array $cart_item ): array {
		return ActiveFields::variation_attributes( $cart_item );
	}
	private function pricing_context( int $line_quantity ): array {
		$ctx = $this->condition_context();
		return [
			'lineQuantity' => max( 1, $line_quantity ),
			'userRole'     => isset( $ctx['user_role'] ) ? (string) $ctx['user_role'] : '',
			'currencyRate' => CurrencyConverter::current_rate(),
		];
	}
	private function graph_inactive_keys( int $form_id, array $fields, array $values ): array {
		return $this->active->inactive_field_keys( $form_id, $fields, $values, $this->condition_context() );
	}
	private function drop_inactive_branch( array $fields, array $inactive ): array {
		if ( empty( $inactive ) ) {
			return $fields;
		}
		return array_values(
			array_filter(
				$fields,
				static function ( $f ) use ( $inactive ) {
					return ! isset( $inactive[ $f->field_key() ] );
				}
			)
		);
	}
	private function product_base_price( int $product_id, int $variation_id = 0 ): float {
		return \Blakol\Configurator\Helpers\ProductInfo::line_price( $product_id, $variation_id );
	}
	private function current_post_values(): array {
		if ( null !== $this->cached_post_values ) {
			return $this->cached_post_values;
		}
		$this->cached_post_values = [];
		if ( ! isset( $_POST[ self::NONCE_FIELD ] ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST[ self::NONCE_FIELD ] ) ), self::NONCE_ACTION ) ) {
			$this->configuration_refused = isset( $_POST['blakol_cfw_configuration'] );
			return [];
		}
		$posted = isset( $_POST['blakol_cfw_configuration'] ) ? wp_unslash( $_POST['blakol_cfw_configuration'] ) : []; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- JSON strings, decoded and cleaned below.
		$decoded = [];
		foreach ( is_array( $posted ) ? $posted : [] as $form_id => $json ) {
			$form_id = (int) $form_id;
			if ( $form_id <= 0 || ! is_string( $json ) || '' === $json ) {
				continue;
			}
			$values = json_decode( $json, true );
			if ( ! is_array( $values ) ) {
				continue;
			}
			$decoded[ $form_id ] = self::clean_decoded( $values );
		}
		$this->cached_post_values = $decoded;
		return $decoded;
	}
	private static function clean_decoded( array $values ): array {
		$clean = [];
		foreach ( $values as $key => $value ) {
			$key = is_int( $key ) ? $key : wp_check_invalid_utf8( (string) $key );
			if ( is_array( $value ) ) {
				$clean[ $key ] = self::clean_decoded( $value );
			} elseif ( is_string( $value ) ) {
				$clean[ $key ] = wp_check_invalid_utf8( $value );
			} elseif ( null === $value || is_bool( $value ) || is_int( $value ) || is_float( $value ) ) {
				$clean[ $key ] = $value;
			}
		}
		return $clean;
	}
	private function assigned_form_ids( int $product_id ): array {
		$forms = $this->resolver->resolve( $product_id );
		$ids   = [];
		foreach ( $forms as $form ) {
			$id = $form->id();
			if ( null !== $id ) {
				$ids[] = $id;
			}
		}
		return $ids;
	}
	private function validate_values( Form $form, array $fields, array $raw_values ): WP_Error {
		$clean = $this->sanitize_values( $fields, $raw_values );
		$inactive = $this->graph_inactive_keys( (int) $form->id(), $fields, $clean );
		$visible_keys = [];
		foreach ( $this->conditions->visible_fields( $fields, $clean, $this->condition_context() ) as $vf ) {
			$visible_keys[ $vf->field_key() ] = true;
		}
		$errors = new WP_Error();
		foreach ( $fields as $field ) {
			$type = $this->field_types->get( $field->field_type() );
			if ( null === $type ) {
				continue;
			}
			if ( isset( $inactive[ $field->field_key() ] ) ) {
				continue;
			}
			if ( ! isset( $visible_keys[ $field->field_key() ] ) ) {
				continue;
			}
			$value  = $raw_values[ $field->field_key() ] ?? null;
			$result = $type->validate_submitted( $value, $field );
			if ( $result instanceof WP_Error ) {
				foreach ( $result->get_error_codes() as $code ) {
					$errors->add( $code, $result->get_error_message( $code ) );
				}
			}
		}
		return $errors;
	}
	private function sanitize_values( array $fields, array $raw_values ): array {
		$sanitised = [];
		foreach ( $fields as $field ) {
			$type = $this->field_types->get( $field->field_type() );
			if ( null === $type ) {
				continue;
			}
			$raw                              = $raw_values[ $field->field_key() ] ?? null;
			$sanitised[ $field->field_key() ] = $type->sanitize_submitted( $raw, $field );
		}
		return $sanitised;
	}
}
