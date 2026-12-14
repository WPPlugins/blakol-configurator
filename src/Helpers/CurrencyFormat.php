<?php
/**
 * The currency format the browser uses for live prices, so they look like
 * the store's other prices.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Helpers;
use Blakol\Configurator\Settings\SettingsRepository;
defined( 'ABSPATH' ) || exit;
final class CurrencyFormat {
	private const POSITIONS = array( 'left', 'right', 'left_space', 'right_space' );
	public static function params( ?SettingsRepository $settings = null ): array {
		$settings = $settings ?? new SettingsRepository();
		$symbol = function_exists( 'get_woocommerce_currency_symbol' )
			? html_entity_decode( get_woocommerce_currency_symbol(), ENT_QUOTES, 'UTF-8' )
			: '';
		if ( $settings->price_format_use_wc() ) {
			$params = array(
				'symbol'       => $symbol,
				'position'     => self::wc_position(),
				'decimals'     => function_exists( 'wc_get_price_decimals' )
					? (int) wc_get_price_decimals() : 2,
				'decimal_sep'  => function_exists( 'wc_get_price_decimal_separator' )
					? (string) wc_get_price_decimal_separator() : '.',
				'thousand_sep' => function_exists( 'wc_get_price_thousand_separator' )
					? (string) wc_get_price_thousand_separator() : ',',
			);
		} else {
			$params = array(
				'symbol'       => $symbol,
				'position'     => $settings->price_currency_pos(),
				'decimals'     => $settings->price_decimals(),
				'decimal_sep'  => $settings->price_decimal_sep(),
				'thousand_sep' => $settings->price_thousand_sep(),
			);
		}
		$params = apply_filters( 'blakol_cfw_currency_format', $params );
		return self::normalise( $params );
	}
	private static function wc_position(): string {
		$pos = function_exists( 'get_option' )
			? (string) get_option( 'woocommerce_currency_pos', 'left' )
			: 'left';
		return in_array( $pos, self::POSITIONS, true ) ? $pos : 'left';
	}
	private static function normalise( $params ): array {
		$params = is_array( $params ) ? $params : array();
		$pos = isset( $params['position'] ) ? (string) $params['position'] : 'left';
		$decimals = isset( $params['decimals'] ) && is_numeric( $params['decimals'] )
			? (int) $params['decimals'] : 2;
		$decimals = max( 0, min( 6, $decimals ) );
		return array(
			'symbol'       => isset( $params['symbol'] ) && is_scalar( $params['symbol'] )
				? (string) $params['symbol'] : '',
			'position'     => in_array( $pos, self::POSITIONS, true ) ? $pos : 'left',
			'decimals'     => $decimals,
			'decimal_sep'  => isset( $params['decimal_sep'] ) && is_scalar( $params['decimal_sep'] ) && '' !== (string) $params['decimal_sep']
				? (string) $params['decimal_sep'] : '.',
			'thousand_sep' => isset( $params['thousand_sep'] ) && is_scalar( $params['thousand_sep'] )
				? (string) $params['thousand_sep'] : '',
		);
	}
}
