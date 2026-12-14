<?php
/**
 * The `is_not_empty` condition operator.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\ConditionalLogic\Operator;
defined( 'ABSPATH' ) || exit;
final class NotEmptyOperator extends AbstractOperator {
	public function id(): string {
		return 'is_not_empty';
	}
	public function label(): string {
		return __( 'is not empty', 'blakol-configurator' );
	}
	public function ui_input_type(): string {
		return 'none';
	}
	public function evaluate( $field_value, $expected_value, array $context = [] ): bool {
		unset( $expected_value, $context );
		return ! EmptyOperator::is_empty( $field_value );
	}
}
