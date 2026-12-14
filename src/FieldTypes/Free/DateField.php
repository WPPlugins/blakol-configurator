<?php
/**
 * The date field type, using the browser's own date picker.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\FieldTypes\Free;
use Blakol\Configurator\Domain\Field;
use Blakol\Configurator\FieldTypes\AbstractFieldType;
use WP_Error;
defined( 'ABSPATH' ) || exit;
final class DateField extends AbstractFieldType {
	private const ISO_DATE = 'Y-m-d';
	public function type(): string {
		return 'date';
	}
	public function label(): string {
		return __( 'Date', 'blakol-configurator' );
	}
	public function category(): string {
		return 'basic';
	}
	public function default_config(): array {
		return [
			'default'        => '',
			'min'            => '',
			'max'            => '',
			'display_format' => 'site',
		];
	}
	public const DISPLAY_FORMATS = [ 'site', 'Y-m-d', 'd.m.Y', 'd/m/Y', 'm/d/Y', 'j F Y' ];
	public static function resolve_display_format( $choice ): string {
		$choice = is_string( $choice ) ? $choice : 'site';
		if ( 'site' !== $choice && in_array( $choice, self::DISPLAY_FORMATS, true ) ) {
			return $choice;
		}
		$site = (string) get_option( 'date_format' );
		return '' !== $site ? $site : self::ISO_DATE;
	}
	public static function format_iso( string $iso, string $format ): string {
		$dt = \DateTimeImmutable::createFromFormat( '!' . self::ISO_DATE, $iso, wp_timezone() );
		if ( ! $dt instanceof \DateTimeImmutable ) {
			return $iso;
		}
		$out = wp_date( $format, $dt->getTimestamp() );
		return is_string( $out ) ? $out : $iso;
	}
	public function cart_display( $value, Field $field ): string {
		$value = (string) $value;
		if ( ! self::is_iso_date( $value ) ) {
			return $value;
		}
		$config = $field->config();
		return self::format_iso(
			$value,
			self::resolve_display_format( $config['display_format'] ?? 'site' )
		);
	}
	public function render( Field $field, $value, array $context ): string {
		unset( $context );
		$config = $field->config();
		$attrs  = [
			'type'  => 'date',
			'name'  => 'blakol_cfw_field[' . $field->field_key() . ']',
			'id'    => 'blakol-cfw-field-' . $field->field_key(),
			'value' => self::is_iso_date( (string) ( $value ?? '' ) ) ? (string) $value : '',
		];
		if ( $field->is_required() ) {
			$attrs['required'] = 'required';
		}
		if ( isset( $config['min'] ) && self::is_iso_date( (string) $config['min'] ) ) {
			$attrs['min'] = (string) $config['min'];
		}
		if ( isset( $config['max'] ) && self::is_iso_date( (string) $config['max'] ) ) {
			$attrs['max'] = (string) $config['max'];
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
		$value = (string) $value;
		if ( ! self::is_iso_date( $value ) ) {
			return new WP_Error(
				'blakol_cfw_field_invalid_date',
				sprintf(
					/* translators: %s: field label */
					__( '%s must be a valid date.', 'blakol-configurator' ),
					self::field_name( $field )
				)
			);
		}
		$config = $field->config();
		$min    = isset( $config['min'] ) ? (string) $config['min'] : '';
		$max    = isset( $config['max'] ) ? (string) $config['max'] : '';
		if ( self::is_iso_date( $min ) && $value < $min ) {
			return new WP_Error(
				'blakol_cfw_field_date_below_min',
				sprintf(
					/* translators: 1: field label, 2: earliest date */
					__( '%1$s must be on or after %2$s.', 'blakol-configurator' ),
					self::field_name( $field ),
					$min
				)
			);
		}
		if ( self::is_iso_date( $max ) && $value > $max ) {
			return new WP_Error(
				'blakol_cfw_field_date_above_max',
				sprintf(
					/* translators: 1: field label, 2: latest date */
					__( '%1$s must be on or before %2$s.', 'blakol-configurator' ),
					self::field_name( $field ),
					$max
				)
			);
		}
		return true;
	}
	public function sanitize( $value, Field $field ) {
		unset( $field );
		$value = (string) $value;
		return self::is_iso_date( $value ) ? $value : '';
	}
	private static function is_iso_date( string $value ): bool {
		if ( 1 !== preg_match( '/^\d{4}-\d{2}-\d{2}$/', $value ) ) {
			return false;
		}
		$dt = \DateTimeImmutable::createFromFormat( '!' . self::ISO_DATE, $value );
		return $dt instanceof \DateTimeImmutable && $dt->format( self::ISO_DATE ) === $value;
	}
}
