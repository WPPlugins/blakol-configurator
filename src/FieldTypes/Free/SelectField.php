<?php
/**
 * SelectField — dropdown with an admin-defined options list.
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
final class SelectField extends AbstractFieldType {
	use HasOptions;
	public function type(): string {
		return 'select';
	}
	public function label(): string {
		return __( 'Select / dropdown', 'blakol-configurator' );
	}
	public function category(): string {
		return 'selection';
	}
	public function default_config(): array {
		return [
			'options'     => [],
			'default'     => '',
			'placeholder' => '',
		];
	}
	public function render( Field $field, $value, array $context ): string {
		unset( $context );
		$config      = $field->config();
		$options     = self::normalize_options( $config['options'] ?? [] );
		$placeholder = isset( $config['placeholder'] ) ? (string) $config['placeholder'] : '';
		$current     = null === $value ? '' : (string) $value;
		$attrs = [
			'name' => 'blakol_cfw_field[' . $field->field_key() . ']',
			'id'   => 'blakol-cfw-field-' . $field->field_key(),
		];
		if ( $field->is_required() ) {
			$attrs['required'] = 'required';
		}
		$attr_html = '';
		foreach ( $attrs as $name => $attr_value ) {
			$attr_html .= sprintf( ' %s="%s"', esc_attr( $name ), esc_attr( $attr_value ) );
		}
		$options_html = '';
		if ( '' !== $placeholder || ! $field->is_required() ) {
			$options_html .= sprintf(
				'<option value="" %s>%s</option>',
				selected( '' === $current, true, false ),
				esc_html( $placeholder )
			);
		}
		foreach ( $options as $option ) {
			$options_html .= sprintf(
				'<option value="%s" %s>%s</option>',
				esc_attr( $option['value'] ),
				selected( $current, $option['value'], false ),
				esc_html( $option['label'] )
			);
		}
		return sprintf(
			'<select%s>%s</select>',
			$attr_html,
			$options_html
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
		$options = self::normalize_options( $field->config()['options'] ?? [] );
		$allowed = array_column( $options, 'value' );
		if ( ! in_array( (string) $value, array_map( 'strval', $allowed ), true ) ) {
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
		$options = self::normalize_options( $field->config()['options'] ?? [] );
		$allowed = array_map( 'strval', array_column( $options, 'value' ) );
		$value = (string) $value;
		return in_array( $value, $allowed, true ) ? $value : '';
	}
	public function cart_display( $value, Field $field ): string {
		$options = self::normalize_options( $field->config()['options'] ?? [] );
		$value   = (string) $value;
		foreach ( $options as $option ) {
			if ( (string) $option['value'] === $value ) {
				return (string) $option['label'];
			}
		}
		return $value;
	}
}
