<?php
/**
 * The `is_empty` condition operator.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\ConditionalLogic\Operator;
defined( 'ABSPATH' ) || exit;
final class EmptyOperator extends AbstractOperator {
	public function id(): string {
		return 'is_empty';
	}
	public function label(): string {
		return __( 'is empty', 'blakol-configurator' );
	}
	public function ui_input_type(): string {
		return 'none';
	}
	public function evaluate( $field_value, $expected_value, array $context = [] ): bool {
		unset( $expected_value, $context );
		return self::is_empty( $field_value );
	}
	public static function is_empty( $value ): bool {
		if ( null === $value ) {
			return true;
		}
		if ( false === $value ) {
			return true;
		}
		if ( is_string( $value ) && '' === trim( $value ) ) {
			return true;
		}
		if ( is_array( $value ) && 0 === count( $value ) ) {
			return true;
		}
		return false;
	}
}
