<?php
/**
 * Normalises condition-tree JSON into a shape the Engine can evaluate.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\ConditionalLogic;
defined( 'ABSPATH' ) || exit;
final class RuleParser {
	public const SHAPE_SINGLE  = 'single';
	public const SHAPE_GROUP   = 'group';
	public const SHAPE_INVALID = 'invalid';
	public function classify( ?array $raw ): string {
		if ( null === $raw || empty( $raw ) ) {
			return self::SHAPE_INVALID;
		}
		if ( isset( $raw['logic'], $raw['rules'] ) ) {
			return self::SHAPE_GROUP;
		}
		if ( isset( $raw['field'], $raw['operator'] ) ) {
			return self::SHAPE_SINGLE;
		}
		return self::SHAPE_INVALID;
	}
	public function parse_single( array $raw ): ?array {
		if ( ! isset( $raw['field'], $raw['operator'] ) ) {
			return null;
		}
		$field    = (string) $raw['field'];
		$operator = (string) $raw['operator'];
		if ( '' === $field || '' === $operator ) {
			return null;
		}
		return [
			'field'    => $field,
			'operator' => $operator,
			'value'    => $raw['value'] ?? null,
		];
	}
}
