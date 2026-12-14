<?php
/**
 * Catalogue of every plugin setting: path, type, default, sanitizer and
 * allowed values.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Settings;
use Blakol\Configurator\Domain\Form;
defined( 'ABSPATH' ) || exit;
final class SettingsKeys {
	public const SCOPE_GLOBAL = 'global';
	public const SCOPE_FORM_DEFAULT = 'form_default';
	public static function all(): array {
		$bool   = static fn( $v ) => true === $v || 1 === $v || '1' === $v || 'true' === $v;
		$intpos = static fn( $v, int $min, int $max, int $def ) => (
			is_numeric( $v ) && (int) $v >= $min && (int) $v <= $max ? (int) $v : $def
		);
		$sep1 = static function ( $v ) {
			if ( ! is_scalar( $v ) ) {
				return '';
			}
			$s = wp_strip_all_tags( (string) $v );
			return function_exists( 'mb_substr' ) ? mb_substr( $s, 0, 1 ) : substr( $s, 0, 1 );
		};
		$rows = array(
			'remove_data_on_uninstall'    => array(
				'path'      => 'remove_data_on_uninstall',
				'scope'     => self::SCOPE_GLOBAL,
				'type'      => 'bool',
				'default'   => false,
				'sanitiser' => $bool,
			),
			'data_retention_days'         => array(
				'path'      => 'data_retention_days',
				'scope'     => self::SCOPE_GLOBAL,
				'type'      => 'int',
				'default'   => 0,
				'sanitiser' => static function ( $v ) use ( $intpos ) {
					return $intpos( $v, 0, 3650, 0 );
				},
			),
			'show_credit'                 => array(
				'path'      => 'show_credit',
				'scope'     => self::SCOPE_GLOBAL,
				'type'      => 'bool',
				'default'   => false,
				'sanitiser' => $bool,
			),
			'cart_details_in_cart'        => array(
				'path'      => 'cart_details.in_cart',
				'scope'     => self::SCOPE_GLOBAL,
				'type'      => 'bool',
				'default'   => true,
				'sanitiser' => $bool,
			),
			'cart_details_in_checkout'    => array(
				'path'      => 'cart_details.in_checkout',
				'scope'     => self::SCOPE_GLOBAL,
				'type'      => 'bool',
				'default'   => true,
				'sanitiser' => $bool,
			),
			'cart_summary_display'        => array(
				'path'      => 'cart_summary.display',
				'scope'     => self::SCOPE_GLOBAL,
				'type'      => 'enum',
				'enum'      => array( 'modal', 'inline' ),
				'default'   => 'modal',
				'sanitiser' => static function ( $v ) {
					return in_array( $v, array( 'modal', 'inline' ), true ) ? $v : 'modal';
				},
			),
			'cart_summary_toggle_html'    => array(
				'path'      => 'cart_summary.toggle_html',
				'scope'     => self::SCOPE_GLOBAL,
				'type'      => 'string',
				'default'   => '',
				'sanitiser' => static fn( $v ) => is_scalar( $v ) ? wp_kses_post( (string) $v ) : '',
			),
			'cart_summary_title_html'     => array(
				'path'      => 'cart_summary.title_html',
				'scope'     => self::SCOPE_GLOBAL,
				'type'      => 'string',
				'default'   => '',
				'sanitiser' => static fn( $v ) => is_scalar( $v ) ? wp_kses_post( (string) $v ) : '',
			),
			'cart_summary_columns'        => array(
				'path'      => 'cart_summary.columns',
				'scope'     => self::SCOPE_GLOBAL,
				'type'      => 'enum',
				'enum'      => array( '1', '2' ),
				'default'   => '1',
				'sanitiser' => static function ( $v ) {
					$v = is_scalar( $v ) ? (string) $v : '1';
					return in_array( $v, array( '1', '2' ), true ) ? $v : '1';
				},
			),
			'cart_summary_label_position' => array(
				'path'      => 'cart_summary.label_position',
				'scope'     => self::SCOPE_GLOBAL,
				'type'      => 'enum',
				'enum'      => array( 'beside', 'above' ),
				'default'   => 'beside',
				'sanitiser' => static function ( $v ) {
					return in_array( $v, array( 'beside', 'above' ), true ) ? $v : 'beside';
				},
			),
			'cart_summary_show_prices'    => array(
				'path'      => 'cart_summary.show_prices',
				'scope'     => self::SCOPE_GLOBAL,
				'type'      => 'bool',
				'default'   => false,
				'sanitiser' => $bool,
			),
			'price_format_use_wc'         => array(
				'path'      => 'price_format_use_wc',
				'scope'     => self::SCOPE_GLOBAL,
				'type'      => 'bool',
				'default'   => true,
				'sanitiser' => $bool,
			),
			'price_currency_pos'          => array(
				'path'      => 'price_currency_pos',
				'scope'     => self::SCOPE_GLOBAL,
				'type'      => 'enum',
				'enum'      => array( 'left', 'right', 'left_space', 'right_space' ),
				'default'   => 'left',
				'sanitiser' => static function ( $v ) {
					$allowed = array( 'left', 'right', 'left_space', 'right_space' );
					return in_array( $v, $allowed, true ) ? $v : 'left';
				},
			),
			'price_decimals'              => array(
				'path'      => 'price_decimals',
				'scope'     => self::SCOPE_GLOBAL,
				'type'      => 'int',
				'default'   => 2,
				'sanitiser' => static function ( $v ) use ( $intpos ) {
					return $intpos( $v, 0, 6, 2 );
				},
			),
			'price_decimal_sep'           => array(
				'path'      => 'price_decimal_sep',
				'scope'     => self::SCOPE_GLOBAL,
				'type'      => 'string',
				'default'   => '.',
				'sanitiser' => static function ( $v ) use ( $sep1 ) {
					$s = $sep1( $v );
					return '' === $s ? '.' : $s;
				},
			),
			'price_thousand_sep'          => array(
				'path'      => 'price_thousand_sep',
				'scope'     => self::SCOPE_GLOBAL,
				'type'      => 'string',
				'default'   => ',',
				'sanitiser' => $sep1,
			),
			'default_display_mode'        => array(
				'path'      => 'defaults.display_mode',
				'scope'     => self::SCOPE_FORM_DEFAULT,
				'type'      => 'enum',
				'enum'      => array(
					Form::DISPLAY_EMBEDDED,
					Form::DISPLAY_MULTISTEP,
				),
				'default'   => Form::DISPLAY_EMBEDDED,
				'sanitiser' => static function ( $v ) {
					$allowed = array(
						Form::DISPLAY_EMBEDDED,
						Form::DISPLAY_MULTISTEP,
					);
					return in_array( $v, $allowed, true ) ? $v : Form::DISPLAY_EMBEDDED;
				},
			),
			'default_cart_badge_html'     => array(
				'path'      => 'defaults.cart_badge_html',
				'scope'     => self::SCOPE_FORM_DEFAULT,
				'type'      => 'string',
				'default'   => '',
				'sanitiser' => static fn( $v ) => is_scalar( $v ) ? wp_kses_post( (string) $v ) : '',
			),
			'default_multistep_layout'    => array(
				'path'      => 'defaults.multistep.layout',
				'scope'     => self::SCOPE_FORM_DEFAULT,
				'type'      => 'enum',
				'enum'      => array( 'tabs', 'accordion', 'vertical', 'classic' ),
				'default'   => 'tabs',
				'sanitiser' => static function ( $v ) {
					$allowed = array( 'tabs', 'accordion', 'vertical', 'classic' );
					return in_array( $v, $allowed, true ) ? $v : 'tabs';
				},
			),
		);
		return (array) apply_filters( 'blakol_cfw_settings_keys', $rows );
	}
	public static function shipped_shape(): array {
		$shape = array();
		foreach ( self::all() as $entry ) {
			self::set_path( $shape, (string) $entry['path'], $entry['default'] );
		}
		return $shape;
	}
	public static function set_path( array &$target, string $path, $value ): void {
		$segments = explode( '.', $path );
		$leaf     = (string) array_pop( $segments );
		$cursor   = &$target;
		foreach ( $segments as $head ) {
			$head = (string) $head;
			if ( ! isset( $cursor[ $head ] ) || ! is_array( $cursor[ $head ] ) ) {
				$cursor[ $head ] = array();
			}
			$cursor = &$cursor[ $head ];
		}
		$cursor[ $leaf ] = $value;
		unset( $cursor );
	}
	public static function get_path( array $source, string $path, $fallback = null ) {
		$cursor = $source;
		foreach ( explode( '.', $path ) as $segment ) {
			if ( ! is_array( $cursor ) || ! array_key_exists( $segment, $cursor ) ) {
				return $fallback;
			}
			$cursor = $cursor[ $segment ];
		}
		return $cursor;
	}
}
