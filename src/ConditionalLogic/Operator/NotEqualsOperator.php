<?php
/**
 * The `not_equals` condition operator.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\ConditionalLogic\Operator;
defined( 'ABSPATH' ) || exit;
final class NotEqualsOperator extends AbstractOperator {
	public function id(): string {
		return 'not_equals';
	}
	public function label(): string {
		return __( 'does not equal', 'blakol-configurator' );
	}
	public function evaluate( $field_value, $expected_value, array $context = [] ): bool {
		unset( $context );
		return self::to_string( $field_value ) !== self::to_string( $expected_value );
	}
}
