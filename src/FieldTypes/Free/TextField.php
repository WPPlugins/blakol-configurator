<?php
/**
 * TextField — single-line text input.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\FieldTypes\Free;
use Blakol\Configurator\Domain\Field;
use Blakol\Configurator\FieldTypes\AbstractFieldType;
use WP_Error;
defined( 'ABSPATH' ) || exit;
final class TextField extends AbstractFieldType {
	public function type(): string {
		return 'text';
	}
	public function label(): string {
		return __( 'Text (single line)', 'blakol-configurator' );
	}
	public function category(): string {
		return 'basic';
	}
	public function default_config(): array {
		return [
			'default'     => '',
			'max_length'  => 0,
			'digits_only' => false,
		];
	}
	public static function is_digits_only( Field $field ): bool {
		return ! empty( $field->config()['digits_only'] );
	}
	public static function only_digits( string $value ): string {
		return (string) preg_replace( '/[^0-9]+/', '', $value );
	}
	public function render( Field $field, $value, array $context ): string {
		unset( $context );
		$config     = $field->config();
		$max_length = isset( $config['max_length'] ) ? (int) $config['max_length'] : 0;
		$attrs      = [
			'type'        => 'text',
			'name'        => 'blakol_cfw_field[' . $field->field_key() . ']',
			'id'          => 'blakol-cfw-field-' . $field->field_key(),
			'value'       => null === $value ? '' : (string) $value,
			'placeholder' => $field->placeholder() ?? '',
		];
		if ( $field->is_required() ) {
			$attrs['required'] = 'required';
		}
		if ( $max_length > 0 ) {
			$attrs['maxlength'] = (string) $max_length;
		}
		if ( self::is_digits_only( $field ) ) {
			$attrs['inputmode'] = 'numeric';
			$attrs['pattern']   = '[0-9]*';
		}
		return sprintf(
			'<input %s />',
			self::format_attrs( $attrs )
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
		if ( self::is_digits_only( $field ) && ( ! is_scalar( $value ) || self::only_digits( (string) $value ) !== (string) $value ) ) {
			return new WP_Error(
				'blakol_cfw_field_not_digits',
				sprintf(
					/* translators: %s: field label */
					__( '%s can contain digits only (0–9).', 'blakol-configurator' ),
					self::field_name( $field )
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
		$clean = str_replace( [ "\r", "\n", "\t" ], ' ', sanitize_textarea_field( is_scalar( $value ) ? (string) $value : '' ) );
		return self::is_digits_only( $field ) ? self::only_digits( $clean ) : $clean;
	}
	private static function format_attrs( array $attrs ): string {
		$parts = [];
		foreach ( $attrs as $name => $value ) {
			$parts[] = sprintf( '%s="%s"', esc_attr( $name ), esc_attr( $value ) );
		}
		return implode( ' ', $parts );
	}
}
