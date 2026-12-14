<?php
/**
 * Domain and string names shared by the translation plugin integrations.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\I18n;
defined( 'ABSPATH' ) || exit;
final class TranslationContext {
	public const DOMAIN = 'Blakol Configurator';
	public static function form_name_key( int $form_id ): string {
		return 'form-' . $form_id . '-name';
	}
	public static function field_label_key( int $field_id ): string {
		return 'field-' . $field_id . '-label';
	}
	public static function field_placeholder_key( int $field_id ): string {
		return 'field-' . $field_id . '-placeholder';
	}
	public static function field_help_key( int $field_id ): string {
		return 'field-' . $field_id . '-help';
	}
	public static function field_option_label_key( int $field_id, int $index ): string {
		return 'field-' . $field_id . '-option-' . $index . '-label';
	}
	public static function step_title_key( int $step_id ): string {
		return 'step-' . $step_id . '-title';
	}
	public static function step_description_key( int $step_id ): string {
		return 'step-' . $step_id . '-description';
	}
	public static function step_nav_label_key( int $step_id ): string {
		return 'step-' . $step_id . '-nav-label';
	}
}
