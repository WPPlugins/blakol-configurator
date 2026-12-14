<?php
/**
 * Base class for every conditional-logic operator.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\ConditionalLogic\Operator;
defined( 'ABSPATH' ) || exit;
abstract class AbstractOperator {
	abstract public function id(): string;
	abstract public function label(): string;
	public function supports(): array {
		return [ 'single_rule' ];
	}
	public function ui_input_type(): string {
		return 'text';
	}
	abstract public function evaluate( $field_value, $expected_value, array $context = [] ): bool;
	protected static function to_string( $value ): string {
		if ( null === $value ) {
			return '';
		}
		if ( is_bool( $value ) ) {
			return $value ? '1' : '';
		}
		if ( is_array( $value ) ) {
			return '';
		}
		return (string) $value;
	}
}
