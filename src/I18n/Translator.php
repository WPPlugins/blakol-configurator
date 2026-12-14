<?php
/**
 * Translates FORM, field and step strings at render time.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\I18n;
use Blakol\Configurator\Domain\Field;
use Blakol\Configurator\Domain\Form;
use Blakol\Configurator\Domain\Step;
defined( 'ABSPATH' ) || exit;
final class Translator {
	public function translate_form_name( Form $form ): string {
		$id = $form->id();
		if ( null === $id ) {
			return $form->name();
		}
		return self::filter( $form->name(), TranslationContext::form_name_key( $id ) );
	}
	public function translate_field_label( Field $field ): string {
		$id  = $field->id();
		$raw = (string) $field->label();
		if ( null === $id || '' === $raw ) {
			return $raw;
		}
		return self::filter( $raw, TranslationContext::field_label_key( $id ) );
	}
	public function translate_field_placeholder( Field $field ): string {
		$id  = $field->id();
		$raw = (string) $field->placeholder();
		if ( null === $id || '' === $raw ) {
			return $raw;
		}
		return self::filter( $raw, TranslationContext::field_placeholder_key( $id ) );
	}
	public function translate_field_help( Field $field ): string {
		$id  = $field->id();
		$raw = (string) $field->help_text();
		if ( null === $id || '' === $raw ) {
			return $raw;
		}
		return self::filter( $raw, TranslationContext::field_help_key( $id ) );
	}
	public function translate_field_option_label( int $field_id, int $index, string $label ): string {
		if ( $field_id < 1 || '' === $label ) {
			return $label;
		}
		return self::filter( $label, TranslationContext::field_option_label_key( $field_id, $index ) );
	}
	public function translate_step_title( Step $step ): string {
		$id  = $step->id();
		$raw = (string) $step->title();
		if ( null === $id || '' === $raw ) {
			return $raw;
		}
		return self::filter( $raw, TranslationContext::step_title_key( $id ) );
	}
	public function translate_step_description( Step $step ): string {
		$id  = $step->id();
		$raw = (string) $step->description();
		if ( null === $id || '' === $raw ) {
			return $raw;
		}
		return self::filter( $raw, TranslationContext::step_description_key( $id ) );
	}
	public function translate_step_nav_label( Step $step ): string {
		$id  = $step->id();
		$raw = (string) $step->nav_label();
		if ( null === $id || '' === $raw ) {
			return $raw;
		}
		return self::filter( $raw, TranslationContext::step_nav_label_key( $id ) );
	}
	private static function filter( ?string $text, string $name ): string {
		if ( null === $text || '' === $text ) {
			return '';
		}
		// phpcs:disable WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound -- third-party (WPML/Polylang/TranslatePress) filter name; we are the caller, not the owner.
		$translated = apply_filters( 'wpml_translate_single_string', $text, TranslationContext::DOMAIN, $name );
		// phpcs:enable WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound
		return (string) $translated;
	}
}
