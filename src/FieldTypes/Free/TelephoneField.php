<?php
/**
 * The telephone field type, with an optional format pattern.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\FieldTypes\Free;
use Blakol\Configurator\Domain\Field;
use Blakol\Configurator\FieldTypes\AbstractFieldType;
use WP_Error;
defined( 'ABSPATH' ) || exit;
final class TelephoneField extends AbstractFieldType {
	public function type(): string {
		return 'tel';
	}
	public function label(): string {
		return __( 'Telephone', 'blakol-configurator' );
	}
	public function category(): string {
		return 'basic';
	}
	public function default_config(): array {
		return [
			'default' => '',
			'pattern' => '',
		];
	}
	public function render( Field $field, $value, array $context ): string {
		unset( $context );
		$config  = $field->config();
		$pattern = isset( $config['pattern'] ) ? (string) $config['pattern'] : '';
		$attrs   = [
			'type'        => 'tel',
			'name'        => 'blakol_cfw_field[' . $field->field_key() . ']',
			'id'          => 'blakol-cfw-field-' . $field->field_key(),
			'value'       => null === $value ? '' : (string) $value,
			'placeholder' => $field->placeholder() ?? '',
		];
		if ( $field->is_required() ) {
			$attrs['required'] = 'required';
		}
		if ( '' !== $pattern ) {
			$attrs['pattern'] = $pattern;
		}
		$attr_html = '';
		foreach ( $attrs as $name => $attr_value ) {
			$attr_html .= sprintf( ' %s="%s"', esc_attr( $name ), esc_attr( $attr_value ) );
		}
		return sprintf( '<input%s />', $attr_html );
	}
	public function validate( $value, Field $field ) {
		$base = parent::validate( $value, $field );
		if ( $base instanceof WP_Error ) {
			return $base;
		}
		if ( self::value_is_empty( $value ) ) {
			return true;
		}
		$config  = $field->config();
		$pattern = isset( $config['pattern'] ) ? (string) $config['pattern'] : '';
		if ( '' !== $pattern && ! self::matches_pattern( $pattern, (string) $value ) ) {
			return new WP_Error(
				'blakol_cfw_field_invalid_phone',
				sprintf(
					/* translators: %s: field label */
					__( '%s is not in the expected format.', 'blakol-configurator' ),
					self::field_name( $field )
				)
			);
		}
		return true;
	}
	private static function matches_pattern( string $pattern, string $value ): bool {
		$delimited = '#^(?:' . str_replace( '#', '\#', $pattern ) . ')$#u';
		// phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- a bad admin-supplied regex must not warn on the product page; treat as "no constraint".
		$result = @preg_match( $delimited, $value );
		if ( false === $result ) {
			return true;
		}
		return 1 === $result;
	}
}
