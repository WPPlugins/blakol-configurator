<?php
/**
 * Gives the admin screens' JavaScript the same translations as the PHP.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\I18n;
defined( 'ABSPATH' ) || exit;
final class ScriptTranslations {
	public function register(): void {
		add_filter( 'pre_load_script_translations', array( $this, 'from_text_domain' ), 10, 4 );
	}
	public function from_text_domain( $translations, $file, $handle, $domain ) {
		if ( null !== $translations || false !== $file || Loader::TEXT_DOMAIN !== $domain ) {
			return $translations;
		}
		$json = self::to_json(
			get_translations_for_domain( Loader::TEXT_DOMAIN ),
			determine_locale(),
			! self::rides_on_another( (string) $handle )
		);
		return null === $json ? $translations : $json;
	}
	private static function rides_on_another( string $handle ): bool {
		$scripts = wp_scripts();
		if ( ! isset( $scripts->registered[ $handle ] ) ) {
			return false;
		}
		foreach ( (array) $scripts->registered[ $handle ]->deps as $dependency ) {
			$registered = $scripts->registered[ $dependency ] ?? null;
			if ( null !== $registered && Loader::TEXT_DOMAIN === $registered->textdomain ) {
				return true;
			}
		}
		return false;
	}
	public static function to_json( object $translations, string $locale, bool $with_messages = true ): ?string {
		$entries = $translations->entries;
		$headers = $translations->headers;
		$messages = array();
		foreach ( is_array( $entries ) ? $entries : array() as $entry ) {
			$singular = isset( $entry->singular ) ? (string) $entry->singular : '';
			$forms    = isset( $entry->translations ) && is_array( $entry->translations )
				? array_values( array_map( 'strval', $entry->translations ) )
				: array();
			if ( '' === $singular || '' === implode( '', $forms ) ) {
				continue;
			}
			$context          = isset( $entry->context ) ? (string) $entry->context : '';
			$key              = '' === $context ? $singular : $context . "\4" . $singular;
			$messages[ $key ] = $forms;
		}
		if ( array() === $messages ) {
			return null;
		}
		$plural_forms = '';
		foreach ( is_array( $headers ) ? $headers : array() as $name => $value ) {
			if ( 'plural-forms' === strtolower( (string) $name ) ) {
				$plural_forms = (string) $value;
			}
		}
		$header = array(
			'domain' => 'messages',
			'lang'   => $locale,
		);
		if ( '' !== $plural_forms ) {
			$header['plural-forms'] = $plural_forms;
		}
		$encoded = wp_json_encode(
			array(
				'locale_data' => array(
					'messages' => array( '' => $header ) + ( $with_messages ? $messages : array() ),
				),
			)
		);
		return false === $encoded ? null : $encoded;
	}
}
