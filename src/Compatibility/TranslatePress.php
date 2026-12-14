<?php
/**
 * TranslatePress compatibility: strips its markers from data sent to the
 * browser and keeps its live translation off boxes rebuilt as the shopper
 * types.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Compatibility;
defined( 'ABSPATH' ) || exit;
final class TranslatePress {
	private const LIVE_REGIONS = array(
		'.blakol-cfw-step__summary-body',
		'.blakol-cfw-step__summary-group',
		'.blakol-cfw-step__summary-empty',
		'.blakol-cfw-form__summary-body',
		'.blakol-cfw-form__summary-table',
		'.blakol-cfw-form__summary-empty',
	);
	private const MARKER = '/#!trpst#[^#]{0,200}#!trpen#/i';
	public function register(): void {
		add_filter( 'trp_skip_selectors_from_dynamic_translation', array( self::class, 'skip_live_regions' ) );
	}
	public static function skip_live_regions( $selectors ) {
		if ( ! is_array( $selectors ) ) {
			return $selectors;
		}
		return array_values( array_unique( array_merge( $selectors, self::LIVE_REGIONS ) ) );
	}
	public static function clean( $value ) {
		if ( ! class_exists( 'TRP_Translate_Press', false ) ) {
			return $value;
		}
		return self::strip( $value );
	}
	public static function strip( $value ) {
		if ( is_string( $value ) ) {
			if ( false === stripos( $value, '#!trpst#' ) ) {
				return $value;
			}
			$clean = preg_replace( self::MARKER, '', $value );
			return is_string( $clean ) ? $clean : $value;
		}
		if ( is_array( $value ) ) {
			foreach ( $value as $key => $item ) {
				$value[ $key ] = self::strip( $item );
			}
		}
		return $value;
	}
}
