<?php
/**
 * The `contains` condition operator.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\ConditionalLogic\Operator;
defined( 'ABSPATH' ) || exit;
final class ContainsOperator extends AbstractOperator {
	public function id(): string {
		return 'contains';
	}
	public function label(): string {
		return __( 'contains', 'blakol-configurator' );
	}
	public function evaluate( $field_value, $expected_value, array $context = [] ): bool {
		unset( $context );
		$needle = self::to_string( $expected_value );
		if ( '' === $needle ) {
			return true;
		}
		if ( is_array( $field_value ) ) {
			foreach ( $field_value as $entry ) {
				if ( self::to_string( $entry ) === $needle ) {
					return true;
				}
			}
			return false;
		}
		return false !== strpos( self::to_string( $field_value ), $needle );
	}
}
