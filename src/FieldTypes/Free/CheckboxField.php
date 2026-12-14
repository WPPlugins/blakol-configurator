<?php
/**
 * The single checkbox field type.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\FieldTypes\Free;
use Blakol\Configurator\Domain\Field;
use Blakol\Configurator\FieldTypes\AbstractFieldType;
use WP_Error;
defined( 'ABSPATH' ) || exit;
final class CheckboxField extends AbstractFieldType {
	public function type(): string {
		return 'checkbox';
	}
	public function label(): string {
		return __( 'Checkbox (single)', 'blakol-configurator' );
	}
	public function category(): string {
		return 'selection';
	}
	public function default_config(): array {
		return [
			'default'        => false,
			'checkbox_label' => '',
		];
	}
	public function render( Field $field, $value, array $context ): string {
		unset( $context );
		$config         = $field->config();
		$checkbox_label = isset( $config['checkbox_label'] ) ? (string) $config['checkbox_label'] : '';
		if ( '' === $checkbox_label ) {
			$checkbox_label = (string) $field->label();
		}
		$checked  = self::is_truthy( $value );
		$name     = 'blakol_cfw_field[' . $field->field_key() . ']';
		$input_id = 'blakol-cfw-field-' . $field->field_key();
		return sprintf(
			'<label class="blakol-cfw-form__checkbox"><input type="checkbox" name="%s" id="%s" value="1" %s%s /> <span>%s</span></label>',
			esc_attr( $name ),
			esc_attr( $input_id ),
			checked( $checked, true, false ),
			$field->is_required() ? ' required="required"' : '',
			esc_html( $checkbox_label )
		);
	}
	public function validate( $value, Field $field ) {
		if ( $field->is_required() && ! self::is_truthy( $value ) ) {
			return new WP_Error(
				'blakol_cfw_field_required',
				sprintf(
					/* translators: %s: field label */
					__( '%s is required.', 'blakol-configurator' ),
					self::field_name( $field )
				)
			);
		}
		return true;
	}
	public function sanitize( $value, Field $field ) {
		unset( $field );
		return self::is_truthy( $value ) ? '1' : '';
	}
	public function cart_display( $value, Field $field ): string {
		unset( $field );
		return self::is_truthy( $value )
			? __( 'Yes', 'blakol-configurator' )
			: __( 'No', 'blakol-configurator' );
	}
	private static function is_truthy( $value ): bool {
		if ( is_bool( $value ) ) {
			return $value;
		}
		if ( is_int( $value ) ) {
			return 0 !== $value;
		}
		if ( is_string( $value ) ) {
			return in_array(
				strtolower( trim( $value ) ),
				[ '1', 'on', 'true', 'yes' ],
				true
			);
		}
		return false;
	}
}
