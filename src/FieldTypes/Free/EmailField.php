<?php
/**
 * The email address field type.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\FieldTypes\Free;
use Blakol\Configurator\Domain\Field;
use Blakol\Configurator\FieldTypes\AbstractFieldType;
use WP_Error;
defined( 'ABSPATH' ) || exit;
final class EmailField extends AbstractFieldType {
	public const MAX_LENGTH = 254;
	public function type(): string {
		return 'email';
	}
	public function label(): string {
		return __( 'Email', 'blakol-configurator' );
	}
	public function category(): string {
		return 'basic';
	}
	public function default_config(): array {
		return [
			'default' => '',
		];
	}
	public function render( Field $field, $value, array $context ): string {
		unset( $context );
		$attrs = [
			'type'        => 'email',
			'name'        => 'blakol_cfw_field[' . $field->field_key() . ']',
			'id'          => 'blakol-cfw-field-' . $field->field_key(),
			'value'       => null === $value ? '' : (string) $value,
			'placeholder' => $field->placeholder() ?? '',
			'maxlength'   => (string) self::MAX_LENGTH,
		];
		if ( $field->is_required() ) {
			$attrs['required'] = 'required';
		}
		$attr_html = '';
		foreach ( $attrs as $name => $attr_value ) {
			$attr_html .= sprintf( ' %s="%s"', esc_attr( $name ), esc_attr( $attr_value ) );
		}
		return sprintf( '<input%s />', $attr_html );
	}
	public function max_value_length( Field $field ): int {
		unset( $field );
		return self::MAX_LENGTH;
	}
	public function validate( $value, Field $field ) {
		$base = parent::validate( $value, $field );
		if ( $base instanceof WP_Error ) {
			return $base;
		}
		if ( self::value_is_empty( $value ) ) {
			return true;
		}
		if ( ! is_email( (string) $value ) ) {
			return new WP_Error(
				'blakol_cfw_field_invalid_email',
				sprintf(
					/* translators: %s: field label */
					__( '%s must be a valid email address.', 'blakol-configurator' ),
					self::field_name( $field )
				)
			);
		}
		return true;
	}
	public function sanitize( $value, Field $field ) {
		unset( $field );
		return sanitize_email( (string) $value );
	}
}
