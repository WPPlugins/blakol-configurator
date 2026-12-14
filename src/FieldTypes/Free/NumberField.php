<?php
/**
 * The number field type, with min, max and step limits.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\FieldTypes\Free;
use Blakol\Configurator\Domain\Field;
use Blakol\Configurator\FieldTypes\AbstractFieldType;
use WP_Error;
defined( 'ABSPATH' ) || exit;
final class NumberField extends AbstractFieldType {
	public function type(): string {
		return 'number';
	}
	public function label(): string {
		return __( 'Number', 'blakol-configurator' );
	}
	public function category(): string {
		return 'basic';
	}
	public function default_config(): array {
		return [
			'default' => '',
			'min'     => null,
			'max'     => null,
			'step'    => 1,
		];
	}
	public function render( Field $field, $value, array $context ): string {
		unset( $context );
		$config = $field->config();
		$attrs  = [
			'type'        => 'number',
			'name'        => 'blakol_cfw_field[' . $field->field_key() . ']',
			'id'          => 'blakol-cfw-field-' . $field->field_key(),
			'value'       => null === $value || '' === $value ? '' : (string) $value,
			'placeholder' => $field->placeholder() ?? '',
		];
		if ( $field->is_required() ) {
			$attrs['required'] = 'required';
		}
		if ( isset( $config['min'] ) ) {
			$attrs['min'] = (string) $config['min'];
		}
		if ( isset( $config['max'] ) ) {
			$attrs['max'] = (string) $config['max'];
		}
		if ( isset( $config['step'] ) ) {
			$attrs['step'] = (string) $config['step'];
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
		if ( '' === $value || null === $value ) {
			return true;
		}
		if ( ! is_numeric( $value ) ) {
			return new WP_Error(
				'blakol_cfw_field_not_numeric',
				sprintf(
					/* translators: %s: field label */
					__( '%s must be a number.', 'blakol-configurator' ),
					self::field_name( $field )
				)
			);
		}
		$numeric = (float) $value;
		$config  = $field->config();
		if ( isset( $config['min'] ) && $numeric < (float) $config['min'] ) {
			return new WP_Error(
				'blakol_cfw_field_below_min',
				sprintf(
					/* translators: 1: field label, 2: minimum */
					__( '%1$s must be at least %2$s.', 'blakol-configurator' ),
					self::field_name( $field ),
					(string) $config['min']
				)
			);
		}
		if ( isset( $config['max'] ) && $numeric > (float) $config['max'] ) {
			return new WP_Error(
				'blakol_cfw_field_above_max',
				sprintf(
					/* translators: 1: field label, 2: maximum */
					__( '%1$s must be at most %2$s.', 'blakol-configurator' ),
					self::field_name( $field ),
					(string) $config['max']
				)
			);
		}
		$step = isset( $config['step'] ) && is_numeric( $config['step'] ) ? (float) $config['step'] : 0.0;
		$min  = isset( $config['min'] ) && is_numeric( $config['min'] ) ? (float) $config['min'] : null;
		if ( ! self::value_on_step( $numeric, $step, $min ) ) {
			return new WP_Error(
				'blakol_cfw_field_off_step',
				sprintf(
					/* translators: 1: field label, 2: step increment */
					__( '%1$s must be in steps of %2$s.', 'blakol-configurator' ),
					self::field_name( $field ),
					self::num_label( $step )
				)
			);
		}
		return true;
	}
	public function sanitize( $value, Field $field ) {
		if ( '' === $value || null === $value ) {
			return '';
		}
		if ( ! is_numeric( $value ) ) {
			return '';
		}
		$config = $field->config();
		$step   = $config['step'] ?? 1;
		if ( is_int( $step ) || ( is_string( $step ) && ctype_digit( $step ) ) ) {
			return (int) $value;
		}
		return (float) $value;
	}
}
