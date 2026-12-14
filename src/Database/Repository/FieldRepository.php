<?php
/**
 * CRUD over the `blakol_cfw_fields` table.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Database\Repository;
use Blakol\Configurator\Domain\Field;
defined( 'ABSPATH' ) || exit;
// phpcs:disable WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- the plugin's own tables (no WordPress API covers them); FORM reads are cached in Database\Cache.
final class FieldRepository {
	private \wpdb $wpdb;
	private FormRepository $forms;
	private string $table;
	public function __construct( \wpdb $wpdb, FormRepository $forms ) {
		$this->wpdb  = $wpdb;
		$this->forms = $forms;
		$this->table = $wpdb->prefix . 'blakol_cfw_fields';
	}
	public function find( int $id ): ?Field {
		$wpdb = $this->wpdb;
		$row = $wpdb->get_row(
			$wpdb->prepare( 'SELECT * FROM %i WHERE id = %d LIMIT 1', $this->table, $id )
		);
		return null === $row ? null : $this->hydrate( $row );
	}
	public function find_by_form( int $form_id, ?int $step_id = null ): array {
		$wpdb = $this->wpdb;
		if ( null === $step_id ) {
			$rows = $wpdb->get_results(
				$wpdb->prepare(
					'SELECT * FROM %i
					 WHERE form_id = %d AND parent_field_id IS NULL
					 ORDER BY sort_order ASC, id ASC',
					$this->table,
					$form_id
				)
			);
		} else {
			$rows = $wpdb->get_results(
				$wpdb->prepare(
					'SELECT * FROM %i
					 WHERE form_id = %d AND parent_field_id IS NULL AND step_id = %d
					 ORDER BY sort_order ASC, id ASC',
					$this->table,
					$form_id,
					$step_id
				)
			);
		}
		if ( ! is_array( $rows ) ) {
			return [];
		}
		return array_map( [ $this, 'hydrate' ], $rows );
	}
	public function find_by_key( int $form_id, string $key ): ?Field {
		$wpdb = $this->wpdb;
		$row = $wpdb->get_row(
			$wpdb->prepare(
				'SELECT * FROM %i WHERE form_id = %d AND field_key = %s LIMIT 1',
				$this->table,
				$form_id,
				$key
			)
		);
		return null === $row ? null : $this->hydrate( $row );
	}
	public function find_children( int $parent_field_id ): array {
		$wpdb = $this->wpdb;
		$rows = $wpdb->get_results(
			$wpdb->prepare(
				'SELECT * FROM %i
				 WHERE parent_field_id = %d
				 ORDER BY sort_order ASC, id ASC',
				$this->table,
				$parent_field_id
			)
		);
		if ( ! is_array( $rows ) ) {
			return [];
		}
		return array_map( [ $this, 'hydrate' ], $rows );
	}
	public function find_children_by_form( int $form_id ): array {
		$wpdb = $this->wpdb;
		$rows = $wpdb->get_results(
			$wpdb->prepare(
				'SELECT * FROM %i
				 WHERE form_id = %d AND parent_field_id IS NOT NULL
				 ORDER BY sort_order ASC, id ASC',
				$this->table,
				$form_id
			)
		);
		if ( ! is_array( $rows ) ) {
			return [];
		}
		return array_map( [ $this, 'hydrate' ], $rows );
	}
	public function find_runtime_fields( int $form_id ): array {
		$top = $this->find_by_form( $form_id );
		$has_section = false;
		foreach ( $top as $field ) {
			if ( 'section' === $field->field_type() ) {
				$has_section = true;
				break;
			}
		}
		if ( ! $has_section ) {
			return $top;
		}
		$children_by_parent = [];
		foreach ( $this->find_children_by_form( $form_id ) as $child ) {
			$parent_id = (int) $child->parent_field_id();
			if ( ! isset( $children_by_parent[ $parent_id ] ) ) {
				$children_by_parent[ $parent_id ] = [];
			}
			$children_by_parent[ $parent_id ][] = $child;
		}
		$out = [];
		foreach ( $top as $field ) {
			$out[] = $field;
			if ( 'section' !== $field->field_type() ) {
				continue;
			}
			$section_id = (int) $field->id();
			if ( isset( $children_by_parent[ $section_id ] ) ) {
				foreach ( $children_by_parent[ $section_id ] as $child ) {
					$out[] = $child;
				}
			}
		}
		return $out;
	}
	public function save( Field $field ): int {
		$id = null === $field->id()
			? $this->insert( $field )
			: $this->update( $field );
		$this->forms->bump_version( $field->form_id() );
		return $id;
	}
	public function delete( int $id ): bool {
		$field = $this->find( $id );
		if ( null === $field ) {
			return false;
		}
		$this->delete_recursive( $id );
		$this->forms->bump_version( $field->form_id() );
		return true;
	}
	public function unparent_children( int $parent_field_id ): void {
		$wpdb = $this->wpdb;
		$parent = $this->find( $parent_field_id );
		if ( null === $parent ) {
			return;
		}
		$wpdb->update(
			$this->table,
			[ 'parent_field_id' => null ],
			[ 'parent_field_id' => $parent_field_id ],
			[ '%d' ],
			[ '%d' ]
		);
		$this->forms->bump_version( $parent->form_id() );
	}
	public function reorder( int $form_id, array $field_ids ): void {
		$wpdb = $this->wpdb;
		foreach ( $field_ids as $index => $field_id ) {
			$wpdb->update(
				$this->table,
				[ 'sort_order' => (int) $index ],
				[
					'id'      => (int) $field_id,
					'form_id' => $form_id,
				],
				[ '%d' ],
				[ '%d', '%d' ]
			);
		}
		$this->forms->bump_version( $form_id );
	}
	private function hydrate( object $row ): Field {
		return new Field(
			(int) $row->id,
			(int) $row->form_id,
			null === $row->parent_field_id ? null : (int) $row->parent_field_id,
			null === $row->step_id ? null : (int) $row->step_id,
			(string) $row->field_key,
			(string) $row->field_type,
			null === $row->label ? null : (string) $row->label,
			null === $row->placeholder ? null : (string) $row->placeholder,
			null === $row->help_text ? null : (string) $row->help_text,
			(bool) (int) $row->is_required,
			(int) $row->sort_order,
			$this->decode_json_required( (string) $row->config ),
			$this->decode_json_optional( $row->pricing ),
			$this->decode_json_optional( $row->conditions )
		);
	}
	private function insert( Field $field ): int {
		$wpdb = $this->wpdb;
		$result = $wpdb->insert(
			$this->table,
			[
				'form_id'         => $field->form_id(),
				'parent_field_id' => $field->parent_field_id(),
				'step_id'         => $field->step_id(),
				'field_key'       => $field->field_key(),
				'field_type'      => $field->field_type(),
				'label'           => $field->label(),
				'placeholder'     => $field->placeholder(),
				'help_text'       => $field->help_text(),
				'is_required'     => $field->is_required() ? 1 : 0,
				'sort_order'      => $field->sort_order(),
				'config'          => (string) wp_json_encode( $field->config() ),
				'pricing'         => null === $field->pricing() ? null : (string) wp_json_encode( $field->pricing() ),
				'conditions'      => null === $field->conditions() ? null : (string) wp_json_encode( $field->conditions() ),
			],
			[ '%d', '%d', '%d', '%s', '%s', '%s', '%s', '%s', '%d', '%d', '%s', '%s', '%s' ]
		);
		if ( false === $result ) {
			throw new \RuntimeException(
				// phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped -- internal exception, not output.
				'Failed to insert Field: ' . (string) $wpdb->last_error
			);
		}
		return (int) $wpdb->insert_id;
	}
	private function update( Field $field ): int {
		$wpdb = $this->wpdb;
		$result = $wpdb->update(
			$this->table,
			[
				'parent_field_id' => $field->parent_field_id(),
				'step_id'         => $field->step_id(),
				'field_key'       => $field->field_key(),
				'field_type'      => $field->field_type(),
				'label'           => $field->label(),
				'placeholder'     => $field->placeholder(),
				'help_text'       => $field->help_text(),
				'is_required'     => $field->is_required() ? 1 : 0,
				'sort_order'      => $field->sort_order(),
				'config'          => (string) wp_json_encode( $field->config() ),
				'pricing'         => null === $field->pricing() ? null : (string) wp_json_encode( $field->pricing() ),
				'conditions'      => null === $field->conditions() ? null : (string) wp_json_encode( $field->conditions() ),
			],
			[ 'id' => $field->id() ],
			[ '%d', '%d', '%s', '%s', '%s', '%s', '%s', '%d', '%d', '%s', '%s', '%s' ],
			[ '%d' ]
		);
		if ( false === $result ) {
			throw new \RuntimeException(
				// phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped -- internal exception, not output.
				'Failed to update Field: ' . (string) $wpdb->last_error
			);
		}
		return (int) $field->id();
	}
	private function delete_recursive( int $id ): void {
		$wpdb = $this->wpdb;
		$children = $this->find_children( $id );
		foreach ( $children as $child ) {
			$child_id = $child->id();
			if ( null !== $child_id ) {
				$this->delete_recursive( $child_id );
			}
		}
		$wpdb->delete( $this->table, [ 'id' => $id ], [ '%d' ] );
	}
	private function decode_json_required( string $value ): array {
		$decoded = json_decode( $value, true );
		return is_array( $decoded ) ? $decoded : [];
	}
	private function decode_json_optional( $value ): ?array {
		if ( null === $value ) {
			return null;
		}
		$decoded = json_decode( (string) $value, true );
		return is_array( $decoded ) ? $decoded : null;
	}
}
