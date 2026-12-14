<?php
/**
 * Reads the active currency switcher's conversion rate so pricing add-ons
 * convert with the store.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Helpers;
defined( 'ABSPATH' ) || exit;
final class CurrencyConverter {
	public static function current_rate(): float {
		$rate = self::detect_rate();
		if ( $rate <= 0.0 ) {
			$rate = 1.0;
		}
		$rate = (float) apply_filters( 'blakol_cfw_pricing_currency_rate', (float) $rate, self::current_code() );
		return $rate > 0.0 ? $rate : 1.0;
	}
	public static function current_code(): string {
		try {
			if ( isset( $GLOBALS['WOOCS'] ) && is_object( $GLOBALS['WOOCS'] ) && isset( $GLOBALS['WOOCS']->current_currency ) ) {
				return (string) $GLOBALS['WOOCS']->current_currency;
			}
			if ( function_exists( 'wcml_get_woocommerce_currency_option' ) && function_exists( 'wcml_get_current_currency' ) ) {
				return (string) wcml_get_current_currency();
			}
			if ( function_exists( 'yay_currency_get_current_currency' ) ) {
				$cur = yay_currency_get_current_currency();
				if ( is_object( $cur ) && isset( $cur->currency ) ) {
					return (string) $cur->currency;
				}
			}
		} catch ( \Throwable $e ) {
			return '';
		}
		return '';
	}
	private static function detect_rate(): float {
		try {
			if ( isset( $GLOBALS['WOOCS'] ) && is_object( $GLOBALS['WOOCS'] ) ) {
				$woocs = $GLOBALS['WOOCS'];
				if ( method_exists( $woocs, 'woocs_exchange_value' ) ) {
					$converted = $woocs->woocs_exchange_value( 1.0 );
					if ( is_numeric( $converted ) ) {
						return (float) $converted;
					}
				}
				if ( isset( $woocs->current_currency, $woocs->rates ) && is_array( $woocs->rates ) ) {
					$cur = $woocs->current_currency;
					if ( isset( $woocs->rates[ $cur ]['rate'] ) && is_numeric( $woocs->rates[ $cur ]['rate'] ) ) {
						return (float) $woocs->rates[ $cur ]['rate'];
					}
				}
			}
		} catch ( \Throwable $e ) {
			return 1.0;
		}
		try {
			if ( has_filter( 'wcml_raw_price_amount' ) ) {
				// phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound
				$converted = apply_filters( 'wcml_raw_price_amount', 1.0 );
				if ( is_numeric( $converted ) && (float) $converted > 0.0 ) {
					return (float) $converted;
				}
			}
		} catch ( \Throwable $e ) {
			return 1.0;
		}
		try {
			if ( function_exists( 'yay_currency_get_current_currency' ) ) {
				$cur = yay_currency_get_current_currency();
				if ( is_object( $cur ) && isset( $cur->rate ) && is_numeric( $cur->rate ) ) {
					return (float) $cur->rate;
				}
			}
			if ( has_filter( 'yay_currency_calculate_price_with_currency' ) ) {
				// phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound
				$converted = apply_filters( 'yay_currency_calculate_price_with_currency', 1.0, null );
				if ( is_numeric( $converted ) && (float) $converted > 0.0 ) {
					return (float) $converted;
				}
			}
		} catch ( \Throwable $e ) {
			return 1.0;
		}
		return 1.0;
	}
}
