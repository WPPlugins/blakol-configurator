<?php
/**
 * Order-item meta as the shop owner sees it.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Admin;
use Blakol\Configurator\Database\Repository\ConfigurationRepository;
use Blakol\Configurator\Frontend\CartIntegration;
use WC_Order_Item;
defined( 'ABSPATH' ) || exit;
final class OrderItemMeta {
	private bool $in_owner_email = false;
	private string $email_format = '';
	private array $email_tables = [];
	private ?ConfigurationRepository $configurations;
	public function __construct( ?ConfigurationRepository $configurations = null ) {
		$this->configurations = $configurations;
	}
	public function register(): void {
		add_filter( 'woocommerce_order_item_display_meta_key', [ $this, 'display_meta_key' ], 10, 2 );
		add_filter( 'woocommerce_hidden_order_itemmeta', [ $this, 'hidden_order_itemmeta' ] );
		add_filter( 'woocommerce_order_item_get_formatted_meta_data', [ $this, 'restore_owner_rows' ], 10, 2 );
		add_filter( 'woocommerce_order_item_get_formatted_meta_data', [ $this, 'draw_answer_tables' ], 20, 2 );
		add_filter( 'woocommerce_order_item_get_formatted_meta_data', [ $this, 'link_uploaded_files' ], 20, 2 );
		add_action( 'woocommerce_email_before_order_table', [ $this, 'enter_email' ], 1, 2 );
		add_action( 'woocommerce_email_after_order_table', [ $this, 'leave_email' ], 99 );
		add_filter( 'woocommerce_email_order_items_args', [ $this, 'enter_email_items' ] );
		add_filter( 'woocommerce_email_order_items_table', [ $this, 'leave_email_items' ] );
		add_filter( 'woocommerce_email_fulfillment_items_args', [ $this, 'enter_email_items' ] );
		add_filter( 'woocommerce_get_email_fulfillment_items_table', [ $this, 'leave_email_items' ] );
		add_action( 'woocommerce_order_item_meta_end', [ $this, 'print_email_tables' ], 10, 2 );
		add_action( 'woocommerce_after_order_itemmeta', [ $this, 'print_order_images' ], 10, 2 );
	}
	public function display_meta_key( $display_key, $meta ): string {
		$key = is_object( $meta ) && isset( $meta->key ) ? (string) $meta->key : '';
		if ( '' === $key ) {
			return (string) $display_key;
		}
		$label = CartIntegration::owner_only_label( $key );
		if ( null === $label ) {
			return (string) $display_key;
		}
		return sprintf(
			/* translators: %s: the field's label. */
			__( '%s (not shown to the customer)', 'blakol-configurator' ),
			$label
		);
	}
	public function hidden_order_itemmeta( $keys ): array {
		$keys   = is_array( $keys ) ? $keys : [];
		$keys[] = CartIntegration::CART_META_UUID;
		$keys[] = CartIntegration::CART_META_FORM_ID;
		$keys[] = CartIntegration::ORDER_META_TABLES;
		$keys[] = CartIntegration::ORDER_META_FILES;
		$keys[] = CartIntegration::ORDER_META_IMAGES;
		return $keys;
	}
	public function restore_owner_rows( $formatted, $item ): array {
		$formatted = is_array( $formatted ) ? $formatted : [];
		if ( ! $this->in_owner_email || ! $item instanceof WC_Order_Item ) {
			return $formatted;
		}
		foreach ( $item->get_meta_data() as $meta ) {
			$data = $meta->get_data();
			$key  = isset( $data['key'] ) ? (string) $data['key'] : '';
			$id   = isset( $data['id'] ) ? (int) $data['id'] : 0;
			if ( 0 === $id || isset( $formatted[ $id ] ) ) {
				continue;
			}
			$label = CartIntegration::owner_only_label( $key );
			if ( null === $label ) {
				continue;
			}
			$value = isset( $data['value'] ) ? $data['value'] : '';
			if ( ! is_scalar( $value ) || '' === (string) $value ) {
				continue;
			}
			$formatted[ $id ] = (object) [
				'key'           => $key,
				'value'         => (string) $value,
				'display_key'   => $this->display_meta_key( $label, (object) [ 'key' => $key ] ),
				'display_value' => wp_kses_post( (string) $value ),
			];
		}
		return $formatted;
	}
	public function draw_answer_tables( $formatted, $item ): array {
		$formatted = is_array( $formatted ) ? $formatted : [];
		if ( 'plain' === $this->email_format || ! $item instanceof WC_Order_Item ) {
			return $formatted;
		}
		if ( defined( 'REST_REQUEST' ) && REST_REQUEST ) {
			return $formatted;
		}
		$stored = $item->get_meta( CartIntegration::ORDER_META_TABLES );
		if ( ! is_array( $stored ) || [] === $stored ) {
			return $formatted;
		}
		$tables = [];
		foreach ( $stored as $key => $entry ) {
			$tables[ rawurldecode( (string) $key ) ] = $entry;
		}
		foreach ( $formatted as $id => $row ) {
			$entry = $tables[ (string) ( $row->key ?? '' ) ] ?? null;
			if ( ! is_array( $entry ) || ! is_array( $entry['table'] ?? null ) ) {
				continue;
			}
			if ( rawurldecode( (string) ( $row->value ?? '' ) ) !== rawurldecode( (string) ( $entry['text'] ?? '' ) ) ) {
				continue;
			}
			$table = self::answer_table_html( $entry['table'] );
			if ( '' === $table ) {
				continue;
			}
			$price = (string) ( $entry['price'] ?? '' );
			$price = '' !== $price ? '<span class="blakol-cfw-order-table__price">(' . esc_html( $price ) . ')</span>' : '';
			if ( 'html' === $this->email_format ) {
				$this->email_tables[ (int) $item->get_id() ][ $id ] = sprintf(
					'<div class="blakol-cfw-order-table-row" style="margin-top:8px;font-size:small;"><span>%s:</span> %s%s</div>',
					wp_kses_post( (string) ( $row->display_key ?? '' ) ),
					$price,
					$table
				);
				unset( $formatted[ $id ] );
				continue;
			}
			$drawn                = clone $row;
			$drawn->display_value = $price
				. '<figure class="blakol-cfw-order-table-box" style="clear:both;width:0;min-width:100%;max-width:100%;margin:0;overflow:auto;">'
				. $table
				. '</figure>';
			$formatted[ $id ]     = $drawn;
		}
		return $formatted;
	}
	public function link_uploaded_files( $formatted, $item ): array {
		$formatted = is_array( $formatted ) ? $formatted : [];
		if ( ! $item instanceof WC_Order_Item ) {
			return $formatted;
		}
		if ( defined( 'REST_REQUEST' ) && REST_REQUEST ) {
			return $formatted;
		}
		$stored = $item->get_meta( CartIntegration::ORDER_META_FILES );
		if ( ! is_array( $stored ) || [] === $stored ) {
			return $formatted;
		}
		$entries = [];
		foreach ( $stored as $key => $entry ) {
			$entries[ rawurldecode( (string) $key ) ] = $entry;
		}
		$plain = 'plain' === $this->email_format;
		foreach ( $formatted as $id => $row ) {
			$entry = $entries[ (string) ( $row->key ?? '' ) ] ?? null;
			if ( ! is_array( $entry ) || ! is_array( $entry['files'] ?? null ) ) {
				continue;
			}
			if ( rawurldecode( (string) ( $row->value ?? '' ) ) !== rawurldecode( (string) ( $entry['text'] ?? '' ) ) ) {
				continue;
			}
			$files = $plain ? self::file_links_text( $entry['files'] ) : self::file_links_html( $entry['files'] );
			if ( '' === $files ) {
				continue;
			}
			$price = (string) ( $entry['price'] ?? '' );
			$value = $files . ( '' !== $price ? ' (' . esc_html( $price ) . ')' : '' );
			$linked                = clone $row;
			$linked->display_value = $plain ? $value : wpautop( $value );
			$formatted[ $id ]      = $linked;
		}
		return $formatted;
	}
	public static function file_links_html( array $files ): string {
		$links = [];
		foreach ( self::valid_files( $files ) as $file ) {
			$links[] = sprintf(
				'<a href="%1$s" target="_blank" rel="noopener noreferrer">%2$s</a>',
				esc_url( $file['url'] ),
				esc_html( $file['name'] )
			);
		}
		return implode( ', ', $links );
	}
	private static function file_links_text( array $files ): string {
		$lines = [];
		foreach ( self::valid_files( $files ) as $file ) {
			$lines[] = esc_html( $file['name'] ) . " \u{2013} " . esc_url( $file['url'] );
		}
		return implode( ', ', $lines );
	}
	private static function valid_files( array $files ): array {
		$out = [];
		foreach ( $files as $file ) {
			$url  = is_array( $file ) && is_string( $file['url'] ?? null ) ? $file['url'] : '';
			$name = is_array( $file ) && is_string( $file['name'] ?? null ) ? $file['name'] : '';
			if ( '' !== $url && '' !== $name ) {
				$out[] = [
					'url'  => $url,
					'name' => $name,
				];
			}
		}
		return $out;
	}
	public static function answer_table_html( array $table ): string {
		$columns = is_array( $table['columns'] ?? null ) ? array_values( $table['columns'] ) : [];
		$rows    = is_array( $table['rows'] ?? null ) ? $table['rows'] : [];
		if ( [] === $columns || [] === $rows ) {
			return '';
		}
		$box     = 'padding:4px 8px !important;width:auto;line-height:1.35;vertical-align:middle;';
		$line    = 'border:1px solid #e2e5e9 !important;';
		$heading = $box . $line . 'color:#5b6b7b;font-weight:600;';
		$start   = function_exists( 'is_rtl' ) && is_rtl() ? 'right' : 'left';
		$label   = static function ( $text ): string {
			return esc_html( str_replace( ' ', "\u{00A0}", (string) $text ) );
		};
		$html = '<tr><td style="' . $box . 'border:0 !important;"></td>';
		foreach ( $columns as $column ) {
			$html .= '<th scope="col" style="' . $heading . 'text-align:center;">' . $label( $column ) . '</th>';
		}
		$html .= '</tr>';
		foreach ( $rows as $row ) {
			$cells = is_array( $row['cells'] ?? null ) ? array_values( $row['cells'] ) : [];
			$html .= '<tr><th scope="row" style="' . $heading . 'text-align:' . $start . ';">' . $label( $row['label'] ?? '' ) . '</th>';
			foreach ( array_keys( $columns ) as $index ) {
				$text  = trim( (string) ( $cells[ $index ] ?? '' ) );
				$html .= '<td style="' . $box . $line . 'text-align:center;">' . esc_html( '' === $text ? '—' : $text ) . '</td>';
			}
			$html .= '</tr>';
		}
		return '<table class="blakol-cfw-order-table" cellspacing="0" cellpadding="0" style="clear:both;width:auto;margin:4px 0 8px;border-collapse:collapse;font-size:13px;">'
			. $html
			. '</table>';
	}
	public function print_order_images( $item_id, $item = null ): void {
		unset( $item_id );
		if ( null === $this->configurations || '' !== $this->email_format || ! is_admin() || ! $item instanceof WC_Order_Item ) {
			return;
		}
		$stored = $item->get_meta( CartIntegration::ORDER_META_IMAGES );
		$uuid   = (string) $item->get_meta( CartIntegration::CART_META_UUID );
		if ( ! is_array( $stored ) || [] === $stored || '' === $uuid ) {
			return;
		}
		$configuration = $this->configurations->find_by_uuid( $uuid );
		if ( null === $configuration ) {
			return;
		}
		$values = $configuration->values_data();
		foreach ( $stored as $meta_key => $entry ) {
			$meta_key = (string) $meta_key;
			$field    = is_array( $entry ) ? (string) ( $entry['field'] ?? '' ) : '';
			if ( '' === $field || (string) $item->get_meta( $meta_key ) !== (string) ( $entry['text'] ?? '' ) ) {
				continue;
			}
			$image = self::image_address( $values[ $field ] ?? null );
			if ( '' === $image ) {
				continue;
			}
			$label = CartIntegration::owner_only_label( $meta_key ) ?? $meta_key;
			printf(
				'<figure class="blakol-cfw-order-image" style="margin:8px 0 0;"><figcaption style="font-size:12px;color:#646970;">%1$s</figcaption><img src="%2$s" alt="%3$s" style="display:block;width:100%%;max-width:300px;height:auto;margin-top:4px;border:1px solid #dcdcde;border-radius:4px;background:#fff;" /></figure>',
				esc_html( $label ),
				esc_attr( $image ),
				esc_attr( $label )
			);
		}
	}
	private static function image_address( $value ): string {
		if ( ! is_string( $value ) || strlen( $value ) > 1800000 ) {
			return '';
		}
		return 1 === preg_match( '#^data:image/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$#', $value ) ? $value : '';
	}
	public function enter_email_items( $args ) {
		$this->email_format = is_array( $args ) && ! empty( $args['plain_text'] ) ? 'plain' : 'html';
		return $args;
	}
	public function leave_email_items( $html ) {
		$this->email_format = '';
		$this->email_tables = [];
		return $html;
	}
	public function print_email_tables( $item_id, $item = null ): void {
		unset( $item );
		if ( 'html' !== $this->email_format ) {
			return;
		}
		foreach ( $this->email_tables[ (int) $item_id ] ?? [] as $html ) {
			echo wp_kses_post( $html );
		}
		unset( $this->email_tables[ (int) $item_id ] );
	}
	public function enter_email( $order, $sent_to_admin = false ): void {
		unset( $order );
		$this->in_owner_email = (bool) $sent_to_admin;
	}
	public function leave_email(): void {
		$this->in_owner_email = false;
	}
}
