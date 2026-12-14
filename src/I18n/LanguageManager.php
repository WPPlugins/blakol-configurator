<?php
/**
 * Detects the site's languages and the current one across WPML, Polylang,
 * TranslatePress and a built-in fallback.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\I18n;
defined( 'ABSPATH' ) || exit;
final class LanguageManager {
	private static string $requested = '';
	public function use_requested_language( string $locale ): bool {
		$locale = trim( $locale );
		if ( '' === $locale || ! in_array( $locale, array_column( $this->languages(), 'code' ), true ) ) {
			return false;
		}
		self::$requested = $locale;
		return true;
	}
	public static function reset_requested_language(): void {
		self::$requested = '';
	}
	public function languages(): array {
		// phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound -- WPML's public filter.
		$wpml = apply_filters( 'wpml_active_languages', null );
		if ( is_array( $wpml ) && ! empty( $wpml ) ) {
			$out = array();
			foreach ( $wpml as $code => $row ) {
				if ( ! is_array( $row ) ) {
					continue;
				}
				$locale = (string) ( $row['default_locale'] ?? self::iso_to_locale( (string) $code ) );
				$out[]  = array(
					'code'   => $locale,
					'native' => (string) ( $row['native_name'] ?? $code ),
					'label'  => (string) ( $row['translated_name'] ?? $row['english_name'] ?? $code ),
				);
			}
			if ( ! empty( $out ) ) {
				return $out;
			}
		}
		if ( function_exists( 'pll_languages_list' ) ) {
			// phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound -- Polylang public API.
			$locales = \pll_languages_list( array( 'fields' => 'locale' ) );
			if ( is_array( $locales ) && ! empty( $locales ) ) {
				$out = array();
				foreach ( $locales as $locale ) {
					$out[] = array(
						'code'   => (string) $locale,
						'native' => (string) $locale,
						'label'  => (string) $locale,
					);
				}
				return $out;
			}
		}
		$trp = get_option( 'trp_settings', null );
		if ( is_array( $trp ) && isset( $trp['translation-languages'] ) && is_array( $trp['translation-languages'] ) ) {
			$out = array();
			foreach ( $trp['translation-languages'] as $locale ) {
				$out[] = array(
					'code'   => (string) $locale,
					'native' => (string) $locale,
					'label'  => (string) $locale,
				);
			}
			if ( ! empty( $out ) ) {
				return $out;
			}
		}
		$default = array(
			array(
				'code'   => get_locale(),
				'native' => get_locale(),
				'label'  => get_locale(),
			),
		);
		$filtered = apply_filters( 'blakol_cfw_languages', $default );
		return is_array( $filtered ) ? $filtered : $default;
	}
	public function current_language(): string {
		if ( '' !== self::$requested ) {
			return self::$requested;
		}
		if ( function_exists( 'pll_current_language' ) ) {
			// phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound -- Polylang public API.
			$pll = \pll_current_language( 'locale' );
			if ( is_string( $pll ) && '' !== $pll ) {
				return $pll;
			}
		}
		// phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound -- WPML's public filter.
		$wpml = apply_filters( 'wpml_current_language', null );
		if ( is_string( $wpml ) && '' !== $wpml ) {
			return self::iso_to_locale( $wpml );
		}
		$trp = self::translatepress_current();
		if ( '' !== $trp ) {
			return $trp;
		}
		return determine_locale();
	}
	public function default_language(): string {
		if ( function_exists( 'pll_default_language' ) ) {
			// phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound -- Polylang public API.
			$default = \pll_default_language( 'locale' );
			if ( is_string( $default ) && '' !== $default ) {
				return $default;
			}
		}
		// phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound -- WPML's public filter.
		$wpml = apply_filters( 'wpml_default_language', null );
		if ( is_string( $wpml ) && '' !== $wpml ) {
			return self::iso_to_locale( $wpml );
		}
		$trp = self::translatepress_default();
		if ( '' !== $trp ) {
			return $trp;
		}
		return get_locale();
	}
	private static function translatepress_default(): string {
		if ( ! class_exists( 'TRP_Translate_Press', false ) ) {
			return '';
		}
		$settings = get_option( 'trp_settings', null );
		return is_array( $settings ) && isset( $settings['default-language'] ) && is_string( $settings['default-language'] )
			? $settings['default-language']
			: '';
	}
	private static function translatepress_current(): string {
		if ( ! class_exists( 'TRP_Translate_Press', false ) ) {
			return '';
		}
		// phpcs:ignore WordPress.NamingConventions.ValidVariableName.VariableNotSnakeCase -- TranslatePress's global.
		global $TRP_LANGUAGE;
		// phpcs:ignore WordPress.NamingConventions.ValidVariableName.VariableNotSnakeCase -- TranslatePress's global.
		return is_string( $TRP_LANGUAGE ) ? $TRP_LANGUAGE : '';
	}
	private static function iso_to_locale( string $iso ): string {
		static $map = array(
			'en' => 'en_US',
			'es' => 'es_ES',
			'fr' => 'fr_FR',
			'de' => 'de_DE',
			'it' => 'it_IT',
			'pt' => 'pt_PT',
			'nl' => 'nl_NL',
			'pl' => 'pl_PL',
			'sv' => 'sv_SE',
			'no' => 'nb_NO',
			'da' => 'da_DK',
			'fi' => 'fi',
			'ru' => 'ru_RU',
			'zh' => 'zh_CN',
			'ja' => 'ja',
			'ko' => 'ko_KR',
			'ar' => 'ar',
			'he' => 'he_IL',
			'tr' => 'tr_TR',
			'cs' => 'cs_CZ',
			'hu' => 'hu_HU',
			'el' => 'el',
			'ro' => 'ro_RO',
			'sk' => 'sk_SK',
			'uk' => 'uk',
			'th' => 'th',
		);
		if ( preg_match( '/^[a-z]{2,3}_[A-Z]{2}$/', $iso ) ) {
			return $iso;
		}
		$lower = strtolower( $iso );
		if ( isset( $map[ $lower ] ) ) {
			return $map[ $lower ];
		}
		return $lower . '_' . strtoupper( $lower );
	}
}
