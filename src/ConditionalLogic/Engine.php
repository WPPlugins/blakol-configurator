<?php
/**
 * Server-side conditional-logic evaluator.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\ConditionalLogic;
use Blakol\Configurator\ConditionalLogic\Operator\Registry as OperatorRegistry;
use Blakol\Configurator\Domain\Field;
defined( 'ABSPATH' ) || exit;
final class Engine {
	private OperatorRegistry $operators;
	private RuleParser $parser;
	public function __construct( OperatorRegistry $operators, RuleParser $parser ) {
		$this->operators = $operators;
		$this->parser    = $parser;
	}
	public static function is_extension_source( string $source ): bool {
		return strlen( $source ) > 4 && 0 === strpos( $source, '__' ) && '__' === substr( $source, -2 );
	}
	public function is_field_visible( Field $field, array $values, array $context = [] ): bool {
		return $this->evaluate( $field->conditions(), $values, $context );
	}
	public function evaluate( $raw, array $values, array $context = [] ): bool {
		$shape = $this->parser->classify( $raw );
		if ( RuleParser::SHAPE_INVALID === $shape ) {
			return true;
		}
		if ( RuleParser::SHAPE_GROUP === $shape ) {
			$result = apply_filters( 'blakol_cfw_evaluate_condition_group', null, (array) $raw, $values, $context, $this );
			return is_bool( $result ) ? $result : true;
		}
		$parsed = $this->parser->parse_single( (array) $raw );
		if ( null === $parsed ) {
			return true;
		}
		return $this->eval_leaf( $parsed, $values, $context );
	}
	public function visible_fields( array $fields, array $values, array $context = [] ): array {
		$effective  = $values;
		$result     = [];
		$prev_keys  = null;
		$max_passes = count( $fields ) + 1;
		for ( $pass = 0; $pass < $max_passes; $pass++ ) {
			$result             = [];
			$visible_keys       = [];
			$hidden_section_ids = [];
			foreach ( $fields as $field ) {
				$visible = $this->is_field_visible( $field, $effective, $context );
				$parent_id = $field->parent_field_id();
				if ( $visible && null !== $parent_id && isset( $hidden_section_ids[ (int) $parent_id ] ) ) {
					$visible = false;
				}
				if ( $visible ) {
					$result[]                            = $field;
					$visible_keys[ $field->field_key() ] = true;
					continue;
				}
				if ( 'section' === $field->field_type() && null !== $field->id() ) {
					$hidden_section_ids[ (int) $field->id() ] = true;
				}
			}
			ksort( $visible_keys );
			if ( null !== $prev_keys && $visible_keys === $prev_keys ) {
				break;
			}
			$prev_keys = $visible_keys;
			$effective = array_intersect_key( $values, $visible_keys );
		}
		return $result;
	}
	private function eval_leaf( array $parsed, array $values, array $context ): bool {
		$operator = $this->operators->get( $parsed['operator'] );
		if ( null === $operator ) {
			return true;
		}
		$field = $parsed['field'];
		if ( ! self::is_extension_source( $field ) ) {
			return $operator->evaluate( $values[ $field ] ?? null, $parsed['value'], $context );
		}
		$resolved = apply_filters( 'blakol_cfw_condition_source', null, $field, $context );
		if ( ! is_array( $resolved ) || ! array_key_exists( 'value', $resolved ) ) {
			return true;
		}
		return $operator->evaluate( $resolved['value'], $parsed['value'], $context );
	}
}
