<?php
/**
 * Validates condition trees before they are stored.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Api\Sanitizer;
use Blakol\Configurator\ConditionalLogic\Engine;
use Blakol\Configurator\ConditionalLogic\Operator\Registry as OperatorRegistry;
use Blakol\Configurator\Database\Repository\FieldRepository;
use WP_Error;
defined( 'ABSPATH' ) || exit;
final class ConditionSanitizer {
	public const UNSUPPORTED = 'blakol_cfw_condition_unsupported';
	private FieldRepository $fields;
	private OperatorRegistry $operators;
	public function __construct( FieldRepository $fields, OperatorRegistry $operators ) {
		$this->fields    = $fields;
		$this->operators = $operators;
	}
	public function sanitize( array $raw, int $form_id, string $self_key, int $self_sort_order ) {
		if ( empty( $raw ) ) {
			return null;
		}
		unset( $self_sort_order );
		if ( isset( $raw['logic'], $raw['rules'] ) || self::is_extension_source( $raw ) ) {
			$result = apply_filters( 'blakol_cfw_sanitize_condition', false, $raw, $form_id, $self_key, $this );
			if ( false !== $result ) {
				return $result;
			}
			return new WP_Error(
				self::UNSUPPORTED,
				__( 'That condition is not available on this site.', 'blakol-configurator' ),
				[ 'status' => 400 ]
			);
		}
		return $this->sanitize_leaf( $raw, $this->field_positions( $form_id ), $self_key, false );
	}
	public function sanitize_leaf( array $raw, array $positions, string $self_key, bool $external_source ) {
		if ( ! isset( $raw['field'], $raw['operator'] ) ) {
			return null;
		}
		$source_key = trim( (string) $raw['field'] );
		$operator   = (string) $raw['operator'];
		if ( '' === $source_key || '' === $operator ) {
			return null;
		}
		if ( ! $this->operators->has( $operator ) ) {
			return new WP_Error(
				self::UNSUPPORTED,
				__( 'That condition operator is not available on this site.', 'blakol-configurator' ),
				[ 'status' => 400 ]
			);
		}
		if ( $source_key === $self_key ) {
			return new WP_Error(
				'blakol_cfw_condition_invalid',
				sprintf(
					/* translators: %s: the key of the field whose rule it is. */
					__( 'The rule on “%s” reads that same field. A rule cannot read its own field: open that field’s conditional logic and pick another field, or turn the rule off.', 'blakol-configurator' ),
					$self_key
				),
				[ 'status' => 400 ]
			);
		}
		if ( ! $external_source && ! array_key_exists( $source_key, $positions ) ) {
			return new WP_Error(
				'blakol_cfw_condition_invalid',
				'' === $self_key
					? sprintf(
						/* translators: %s: the field key the rule points at. */
						__( 'A rule points at “%s”, which is not a field in this FORM. Open the rule and pick a field that exists, or remove the rule.', 'blakol-configurator' ),
						$source_key
					)
					: sprintf(
						/* translators: 1: the field whose rule it is, 2: the field key the rule points at. */
						__( 'The rule on “%1$s” points at “%2$s”, which is not a field in this FORM. Open that field’s conditional logic and pick a field that exists, or turn the rule off.', 'blakol-configurator' ),
						$self_key,
						$source_key
					),
				[ 'status' => 400 ]
			);
		}
		$value = '';
		if ( 'is_empty' !== $operator && 'is_not_empty' !== $operator ) {
			$raw_value = $raw['value'] ?? '';
			$value     = is_scalar( $raw_value ) ? (string) $raw_value : '';
		}
		return [
			'field'    => $source_key,
			'operator' => $operator,
			'value'    => $value,
		];
	}
	public function field_positions( int $form_id ): array {
		$positions = [];
		$pos       = 0;
		foreach ( $this->fields->find_runtime_fields( $form_id ) as $field ) {
			$positions[ $field->field_key() ] = $pos++;
		}
		return $positions;
	}
	private static function is_extension_source( array $raw ): bool {
		return isset( $raw['field'] ) && Engine::is_extension_source( trim( (string) $raw['field'] ) );
	}
}
