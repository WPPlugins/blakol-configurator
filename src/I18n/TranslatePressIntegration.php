<?php
/**
 * Best-effort TranslatePress support for FORM strings.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\I18n;
defined( 'ABSPATH' ) || exit;
final class TranslatePressIntegration {
	public const FILTER_TRANSLATE = 'blakol_cfw_translatepress_translate';
	public function register(): void {
		if ( ! self::is_active() ) {
			return;
		}
		add_filter( 'wpml_translate_single_string', array( $this, 'translate_string' ), 5, 3 );
	}
	public static function is_active(): bool {
		return class_exists( '\TRP_Translate_Press' ) || class_exists( 'TRP_Translate_Press' );
	}
	public function translate_string( $text, $context, $name ) {
		$text    = (string) $text;
		$context = (string) $context;
		$name    = (string) $name;
		if ( '' === $text ) {
			return $text;
		}
		// phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.DynamicHooknameFound
		$piped = apply_filters( self::FILTER_TRANSLATE, $text, $context, $name );
		if ( is_string( $piped ) && '' !== $piped && $piped !== $text ) {
			return $piped;
		}
		$trp = self::trp_instance();
		if ( null === $trp ) {
			return $text;
		}
		$manager = self::translation_manager( $trp );
		if ( null === $manager ) {
			return $text;
		}
		if ( method_exists( $manager, 'process_strings' ) ) {
			$out = $manager->process_strings( array( $text ) );
			if ( is_array( $out ) && isset( $out[0] ) && is_string( $out[0] ) && '' !== $out[0] ) {
				return $out[0];
			}
		}
		return $text;
	}
	private static function trp_instance() {
		$class = class_exists( '\TRP_Translate_Press' )
			? '\TRP_Translate_Press'
			: ( class_exists( 'TRP_Translate_Press' ) ? 'TRP_Translate_Press' : null );
		if ( null === $class ) {
			return null;
		}
		if ( ! method_exists( $class, 'get_trp_instance' ) ) {
			return null;
		}
		$instance = call_user_func( array( $class, 'get_trp_instance' ) );
		return is_object( $instance ) ? $instance : null;
	}
	private static function translation_manager( $trp ) {
		if ( ! method_exists( $trp, 'get_component' ) ) {
			return null;
		}
		$mgr = $trp->get_component( 'translation_manager' );
		return is_object( $mgr ) ? $mgr : null;
	}
}
