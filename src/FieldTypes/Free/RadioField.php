<?php
/**
 * The single-choice radio button field type.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\FieldTypes\Free;
use Blakol\Configurator\Domain\Field;
use Blakol\Configurator\FieldTypes\AbstractFieldType;
use Blakol\Configurator\FieldTypes\Concerns\HasOptions;
use WP_Error;
defined( 'ABSPATH' ) || exit;
final class RadioField extends AbstractFieldType {
	use HasOptions;
	public function type(): string {
		return 'radio';
	}
	public function label(): string {
		return __( 'Radio buttons', 'blakol-configurator' );
	}
	public function category(): string {
		return 'selection';
	}
	public function default_config(): array {
		return [
			'options' => [],
			'default' => '',
		];
	}
	public function render( Field $field, $value, array $context ): string {
		unset( $context );
		$options = self::normalize_options( $field->config()['options'] ?? [] );
		$current = null === $value ? '' : (string) $value;
		$name    = 'blakol_cfw_field[' . $field->field_key() . ']';
		$group_class = ! empty( $field->config()['segmented'] )
			? 'blakol-cfw-form__buttons blakol-cfw-form__buttons--segmented'
			: 'blakol-cfw-form__buttons';
		$items = '';
		foreach ( $options as $index => $option ) {
			$input_id = 'blakol-cfw-field-' . $field->field_key() . '-' . $index;
			$items   .= sprintf(
				'<label class="blakol-cfw-form__button%s"><input type="radio" name="%s" id="%s" value="%s" %s%s /><span class="blakol-cfw-form__button-face">%s</span></label>',
				$current === (string) $option['value'] ? ' is-selected' : '',
				esc_attr( $name ),
				esc_attr( $input_id ),
				esc_attr( $option['value'] ),
				checked( $current, $option['value'], false ),
				$field->is_required() ? ' required="required"' : '',
				esc_html( $option['label'] )
			);
		}
		return sprintf(
			'<fieldset class="%s" role="radiogroup">%s</fieldset>',
			esc_attr( $group_class ),
			$items
		);
	}
	public function validate( $value, Field $field ) {
		$base = parent::validate( $value, $field );
		if ( $base instanceof WP_Error ) {
			return $base;
		}
		if ( self::value_is_empty( $value ) ) {
			return true;
		}
		if ( ! in_array( (string) $value, self::option_values( $field->config()['options'] ?? [] ), true ) ) {
			return new WP_Error(
				'blakol_cfw_field_invalid_option',
				sprintf(
					/* translators: %s: field label */
					__( '%s contains an invalid choice.', 'blakol-configurator' ),
					self::field_name( $field )
				)
			);
		}
		return true;
	}
	public function sanitize( $value, Field $field ) {
		$value = (string) $value;
		return in_array( $value, self::option_values( $field->config()['options'] ?? [] ), true )
			? $value
			: '';
	}
	public function cart_display( $value, Field $field ): string {
		return self::option_label( $field->config()['options'] ?? [], $value );
	}
}
