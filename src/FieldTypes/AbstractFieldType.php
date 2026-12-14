<?php
/**
 * Base class for every field type.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\FieldTypes;
use Blakol\Configurator\Domain\Field;
use WP_Error;
defined( 'ABSPATH' ) || exit;
abstract class AbstractFieldType {
	public const DEFAULT_MAX_VALUE_LENGTH = 10000;
	abstract public function type(): string;
	abstract public function label(): string;
	public function category(): string {
		return 'basic';
	}
	public function supports(): array {
		return [ 'validation' ];
	}
	public function default_config(): array {
		return [];
	}
	abstract public function render( Field $field, $value, array $context ): string;
	public function validate( $value, Field $field ) {
		if ( $field->is_required() && self::value_is_empty( $value ) ) {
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
	public function max_value_length( Field $field ): int {
		unset( $field );
		return self::DEFAULT_MAX_VALUE_LENGTH;
	}
	public function validate_submitted( $value, Field $field ) {
		$max = $this->max_value_length( $field );
		if ( self::longest_string( $value ) > $max ) {
			return new WP_Error(
				'blakol_cfw_field_too_long',
				sprintf(
					/* translators: 1: field label, 2: maximum length */
					__( '%1$s must be %2$d characters or fewer.', 'blakol-configurator' ),
					self::field_name( $field ),
					$max
				)
			);
		}
		return $this->validate( $value, $field );
	}
	public function sanitize_submitted( $value, Field $field ) {
		return $this->sanitize(
			self::clamp_strings( $value, $this->max_value_length( $field ) ),
			$field
		);
	}
	public static function longest_string( $value ): int {
		if ( is_string( $value ) ) {
			return mb_strlen( $value );
		}
		if ( ! is_array( $value ) ) {
			return 0;
		}
		$longest = 0;
		foreach ( $value as $item ) {
			$longest = max( $longest, self::longest_string( $item ) );
		}
		return $longest;
	}
	public static function clamp_strings( $value, int $max ) {
		if ( is_string( $value ) ) {
			return mb_strlen( $value ) > $max ? mb_substr( $value, 0, $max ) : $value;
		}
		if ( ! is_array( $value ) ) {
			return $value;
		}
		foreach ( $value as $key => $item ) {
			$value[ $key ] = self::clamp_strings( $item, $max );
		}
		return $value;
	}
	public function sanitize( $value, Field $field ) {
		unset( $field );
		return sanitize_text_field( (string) $value );
	}
	public function cart_display( $value, Field $field ): string {
		unset( $field );
		return (string) $value;
	}
	public function cart_table( $value, Field $field ): ?array {
		unset( $value, $field );
		return null;
	}
	public function order_files( $value, Field $field ): array {
		unset( $value, $field );
		return [];
	}
	public function order_image( $value, Field $field ): string {
		unset( $value, $field );
		return '';
	}
	protected static function field_name( Field $field ): string {
		$label = (string) ( $field->label() ?? '' );
		return '' !== trim( $label )
			? $label
			: __( 'This field', 'blakol-configurator' );
	}
	protected static function value_is_empty( $value ): bool {
		if ( null === $value ) {
			return true;
		}
		if ( false === $value ) {
			return true;
		}
		if ( is_string( $value ) && '' === trim( $value ) ) {
			return true;
		}
		if ( is_array( $value ) ) {
			foreach ( $value as $leaf ) {
				if ( ! self::value_is_empty( $leaf ) ) {
					return false;
				}
			}
			return true;
		}
		return false;
	}
	protected static function value_on_step( float $value, float $step, ?float $min ): bool {
		if ( $step <= 0.0 ) {
			return true;
		}
		$base     = null === $min ? 0.0 : $min;
		$multiple = ( $value - $base ) / $step;
		return abs( $multiple - round( $multiple ) ) < 1e-6;
	}
	protected static function num_label( float $value ): string {
		$out = rtrim( rtrim( number_format( $value, 6, '.', '' ), '0' ), '.' );
		return '' === $out ? '0' : $out;
	}
	protected static function sanitize_class_list( string $raw ): string {
		$out   = [];
		$parts = preg_split( '/\s+/', trim( $raw ) );
		if ( false === $parts ) {
			return '';
		}
		foreach ( $parts as $cls ) {
			if ( '' === $cls ) {
				continue;
			}
			$clean = sanitize_html_class( $cls );
			if ( '' !== $clean ) {
				$out[] = $clean;
			}
		}
		return implode( ' ', $out );
	}
}
