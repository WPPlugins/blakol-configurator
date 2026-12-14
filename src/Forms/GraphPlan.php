<?php
/**
 * Turns a whole-FORM save into an ordered list of writes.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Forms;
defined( 'ABSPATH' ) || exit;
final class GraphPlan {
	public const SAVED_PREFIX = 'srv-';
	public const TEMP_KEY_PREFIX = '__cfw_tmp_';
	public ?array $error = null;
	public string $window = '';
	public array $form = [];
	public array $delete_field_ids = [];
	public array $delete_step_ids = [];
	public array $steps = [];
	public array $fields = [];
	public array $field_write_order = [];
	public static function build( $body, array $saved_fields, array $saved_steps ): self {
		$plan = new self();
		if (
			! is_array( $body )
			|| ! is_array( $body['form'] ?? null )
			|| ! is_array( $body['steps'] ?? null )
			|| ! is_array( $body['fields'] ?? null )
			|| ! is_string( $body['window'] ?? null )
			|| '' === trim( $body['window'] )
		) {
			return $plan->fail(
				'blakol_cfw_graph_incomplete',
				__( 'The FORM could not be saved: what the builder sent is incomplete. Reload the page and try again.', 'blakol-configurator' ),
				400
			);
		}
		$plan->window = trim( $body['window'] );
		$plan->form   = $body['form'];
		$saved_field_rows = [];
		foreach ( $saved_fields as $row ) {
			if ( is_array( $row ) && isset( $row['id'] ) ) {
				$saved_field_rows[ (int) $row['id'] ] = $row;
			}
		}
		$saved_step_rows = [];
		foreach ( $saved_steps as $row ) {
			if ( is_array( $row ) && isset( $row['id'] ) ) {
				$saved_step_rows[ (int) $row['id'] ] = $row;
			}
		}
		$step_refs  = [];
		$kept_steps = [];
		foreach ( array_values( $body['steps'] ) as $index => $raw ) {
			$ref = is_array( $raw ) && is_string( $raw['ref'] ?? null ) ? trim( $raw['ref'] ) : '';
			if ( '' === $ref || isset( $step_refs[ $ref ] ) ) {
				return $plan->bad_ref( $ref );
			}
			$id = self::saved_id( $ref );
			if ( null !== $id && ! isset( $saved_step_rows[ $id ] ) ) {
				return $plan->bad_ref( $ref );
			}
			$step_refs[ $ref ] = true;
			if ( null !== $id ) {
				$kept_steps[ $id ] = true;
			}
			$branching = self::blob_or_null( $raw['branching_rules'] ?? null );
			$stored    = null === $id ? null : self::blob_or_null( $saved_step_rows[ $id ]['branchingRules'] ?? null );
			$plan->steps[] = [
				'ref'             => $ref,
				'id'              => $id,
				'body'            => [
					'step_key'    => (string) ( $raw['step_key'] ?? '' ),
					'title'       => $raw['title'] ?? '',
					'description' => $raw['description'] ?? '',
					'nav_label'   => $raw['nav_label'] ?? '',
					'sort_order'  => $index,
				],
				'branching'       => $branching,
				'write_branching' => null !== $branching || null !== $stored,
			];
		}
		$field_types = [];
		foreach ( array_values( $body['fields'] ) as $raw ) {
			$ref = is_array( $raw ) && is_string( $raw['ref'] ?? null ) ? trim( $raw['ref'] ) : '';
			if ( '' === $ref || isset( $field_types[ $ref ] ) ) {
				return $plan->bad_ref( $ref );
			}
			$id = self::saved_id( $ref );
			if ( null !== $id && ! isset( $saved_field_rows[ $id ] ) ) {
				return $plan->bad_ref( $ref );
			}
			$field_types[ $ref ] = null === $id
				? (string) ( $raw['type'] ?? '' )
				: (string) ( $saved_field_rows[ $id ]['type'] ?? '' );
		}
		$kept_fields = [];
		foreach ( array_values( $body['fields'] ) as $index => $raw ) {
			$ref = trim( (string) $raw['ref'] );
			$id  = self::saved_id( $ref );
			$step_ref = self::ref_or_null( $raw['step_ref'] ?? null );
			if ( null !== $step_ref && ! isset( $step_refs[ $step_ref ] ) ) {
				return $plan->bad_ref( $step_ref );
			}
			$parent_ref = self::ref_or_null( $raw['parent_ref'] ?? null );
			if (
				null !== $parent_ref
				&& ( $parent_ref === $ref || 'section' !== ( $field_types[ $parent_ref ] ?? null ) )
			) {
				return $plan->bad_ref( $parent_ref );
			}
			$key   = (string) ( $raw['key'] ?? '' );
			$saved = null === $id ? null : $saved_field_rows[ $id ];
			$field_body = [
				'key'         => $key,
				'label'       => $raw['label'] ?? '',
				'placeholder' => $raw['placeholder'] ?? '',
				'help_text'   => $raw['help_text'] ?? '',
				'required'    => ! empty( $raw['required'] ),
				'sort_order'  => $index,
				'config'      => is_array( $raw['config'] ?? null ) ? $raw['config'] : [],
				'pricing'     => self::blob_or_null( $raw['pricing'] ?? null ),
			];
			if ( null === $id ) {
				$field_body['type'] = $field_types[ $ref ];
			} else {
				$kept_fields[ $id ] = true;
			}
			$conditions = self::blob_or_null( $raw['conditions'] ?? null );
			$stored     = null === $saved ? null : self::blob_or_null( $saved['conditions'] ?? null );
			$plan->fields[] = [
				'ref'              => $ref,
				'id'               => $id,
				'key'              => $key,
				'is_section'       => 'section' === $field_types[ $ref ],
				'body'             => $field_body,
				'step_ref'         => $step_ref,
				'parent_ref'       => $parent_ref,
				'conditions'       => $conditions,
				'write_conditions' => null !== $conditions || null !== $stored,
				'renamed'          => null !== $saved && (string) ( $saved['key'] ?? '' ) !== $key,
			];
		}
		foreach ( $plan->fields as $index => $field ) {
			if ( $field['is_section'] ) {
				$plan->field_write_order[] = $index;
			}
		}
		foreach ( $plan->fields as $index => $field ) {
			if ( ! $field['is_section'] ) {
				$plan->field_write_order[] = $index;
			}
		}
		$plan->delete_field_ids = array_values( array_diff( array_keys( $saved_field_rows ), array_keys( $kept_fields ) ) );
		$plan->delete_step_ids  = array_values( array_diff( array_keys( $saved_step_rows ), array_keys( $kept_steps ) ) );
		return $plan;
	}
	public static function remap_positions( $positions, array $refs ): array {
		$out = [];
		if ( ! is_array( $positions ) ) {
			return $out;
		}
		foreach ( $positions as $key => $position ) {
			$key = (string) $key;
			if ( isset( $refs[ $key ] ) ) {
				$out[ self::SAVED_PREFIX . $refs[ $key ] ] = $position;
			} elseif ( 0 === strpos( $key, self::SAVED_PREFIX ) || 0 === strpos( $key, '__cfw_' ) ) {
				$out[ $key ] = $position;
			}
		}
		return $out;
	}
	public static function saved_id( string $ref ): ?int {
		if ( 0 !== strpos( $ref, self::SAVED_PREFIX ) ) {
			return null;
		}
		$digits = substr( $ref, strlen( self::SAVED_PREFIX ) );
		return ctype_digit( $digits ) ? (int) $digits : -1;
	}
	private static function blob_or_null( $value ): ?array {
		return is_array( $value ) && [] !== $value ? $value : null;
	}
	private static function ref_or_null( $value ): ?string {
		if ( ! is_string( $value ) ) {
			return null;
		}
		$value = trim( $value );
		return '' === $value ? null : $value;
	}
	private function bad_ref( string $ref ): self {
		return $this->fail(
			'blakol_cfw_graph_bad_ref',
			__( 'The FORM could not be saved: it refers to a step or field that is not part of it. Reload the page and try again.', 'blakol-configurator' ),
			400,
			$ref
		);
	}
	private function fail( string $code, string $message, int $status, string $ref = '' ): self {
		$this->error = [
			'code'    => $code,
			'message' => $message,
			'status'  => $status,
			'ref'     => $ref,
		];
		return $this;
	}
}
