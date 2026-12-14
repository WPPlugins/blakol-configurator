<?php
/**
 * TextareaField — multi-line text input.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\FieldTypes\Free;
use Blakol\Configurator\Domain\Field;
use Blakol\Configurator\FieldTypes\AbstractFieldType;
use WP_Error;
defined( 'ABSPATH' ) || exit;
final class TextareaField extends AbstractFieldType {
	public function type(): string {
		return 'textarea';
	}
	public function label(): string {
		return __( 'Textarea (multi-line)', 'blakol-configurator' );
	}
	public function category(): string {
		return 'basic';
	}
	public function default_config(): array {
		return [
			'default'    => '',
			'max_length' => 0,
			'rows'       => 4,
		];
	}
	public function render( Field $field, $value, array $context ): string {
		unset( $context );
		$config     = $field->config();
		$rows       = isset( $config['rows'] ) ? max( 1, (int) $config['rows'] ) : 4;
		$max_length = isset( $config['max_length'] ) ? (int) $config['max_length'] : 0;
		$attrs = [
			'name'        => 'blakol_cfw_field[' . $field->field_key() . ']',
			'id'          => 'blakol-cfw-field-' . $field->field_key(),
			'rows'        => (string) $rows,
			'placeholder' => $field->placeholder() ?? '',
		];
		if ( $field->is_required() ) {
			$attrs['required'] = 'required';
		}
		if ( $max_length > 0 ) {
			$attrs['maxlength'] = (string) $max_length;
		}
		$attr_html = '';
		foreach ( $attrs as $name => $attr_value ) {
			$attr_html .= sprintf( ' %s="%s"', esc_attr( $name ), esc_attr( $attr_value ) );
		}
		return sprintf(
			'<textarea%s>%s</textarea>',
			$attr_html,
			esc_textarea( null === $value ? '' : (string) $value )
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
		$config     = $field->config();
		$max_length = isset( $config['max_length'] ) ? (int) $config['max_length'] : 0;
		if ( $max_length > 0 && mb_strlen( (string) $value ) > $max_length ) {
			return new WP_Error(
				'blakol_cfw_field_too_long',
				sprintf(
					/* translators: 1: field label, 2: maximum length */
					__( '%1$s must be %2$d characters or fewer.', 'blakol-configurator' ),
					self::field_name( $field ),
					$max_length
				)
			);
		}
		return true;
	}
	public function max_value_length( Field $field ): int {
		$config = $field->config();
		$own    = isset( $config['max_length'] ) ? (int) $config['max_length'] : 0;
		return max( self::DEFAULT_MAX_VALUE_LENGTH, $own );
	}
	public function sanitize( $value, Field $field ) {
		unset( $field );
		return sanitize_textarea_field( (string) $value );
	}
}
