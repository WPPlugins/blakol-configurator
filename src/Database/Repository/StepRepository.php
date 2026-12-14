<?php
/**
 * CRUD over the `blakol_cfw_steps` table.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Database\Repository;
use Blakol\Configurator\Domain\Step;
defined( 'ABSPATH' ) || exit;
// phpcs:disable WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- the plugin's own tables (no WordPress API covers them); FORM reads are cached in Database\Cache.
final class StepRepository {
	private \wpdb $wpdb;
	private FormRepository $forms;
	private string $table;
	public function __construct( \wpdb $wpdb, FormRepository $forms ) {
		$this->wpdb  = $wpdb;
		$this->forms = $forms;
		$this->table = $wpdb->prefix . 'blakol_cfw_steps';
	}
	public function find( int $id ): ?Step {
		$wpdb = $this->wpdb;
		$row = $wpdb->get_row(
			$wpdb->prepare( 'SELECT * FROM %i WHERE id = %d LIMIT 1', $this->table, $id )
		);
		return null === $row ? null : $this->hydrate( $row );
	}
	public function find_by_form( int $form_id ): array {
		$wpdb = $this->wpdb;
		$rows = $wpdb->get_results(
			$wpdb->prepare(
				'SELECT * FROM %i
				 WHERE form_id = %d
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
	public function save( Step $step ): int {
		$id = null === $step->id()
			? $this->insert( $step )
			: $this->update( $step );
		$this->forms->bump_version( $step->form_id() );
		return $id;
	}
	public function delete( int $id ): bool {
		$wpdb = $this->wpdb;
		$step = $this->find( $id );
		if ( null === $step ) {
			return false;
		}
		$result = $wpdb->delete( $this->table, [ 'id' => $id ], [ '%d' ] );
		if ( is_int( $result ) && $result > 0 ) {
			$this->forms->bump_version( $step->form_id() );
			return true;
		}
		return false;
	}
	private function hydrate( object $row ): Step {
		$branching = null === $row->branching_rules
			? null
			: ( is_array( json_decode( (string) $row->branching_rules, true ) )
				? json_decode( (string) $row->branching_rules, true )
				: null );
		return new Step(
			(int) $row->id,
			(int) $row->form_id,
			(string) $row->step_key,
			null === $row->title ? null : (string) $row->title,
			null === $row->description ? null : (string) $row->description,
			isset( $row->nav_label ) ? (string) $row->nav_label : null,
			(int) $row->sort_order,
			$branching
		);
	}
	private function insert( Step $step ): int {
		$wpdb = $this->wpdb;
		$result = $wpdb->insert(
			$this->table,
			[
				'form_id'         => $step->form_id(),
				'step_key'        => $step->step_key(),
				'title'           => $step->title(),
				'description'     => $step->description(),
				'nav_label'       => $step->nav_label(),
				'sort_order'      => $step->sort_order(),
				'branching_rules' => null === $step->branching_rules()
					? null
					: (string) wp_json_encode( $step->branching_rules() ),
			],
			[ '%d', '%s', '%s', '%s', '%s', '%d', '%s' ]
		);
		if ( false === $result ) {
			throw new \RuntimeException(
				// phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped -- internal exception, not output.
				'Failed to insert Step: ' . (string) $wpdb->last_error
			);
		}
		return (int) $wpdb->insert_id;
	}
	private function update( Step $step ): int {
		$wpdb = $this->wpdb;
		$result = $wpdb->update(
			$this->table,
			[
				'step_key'        => $step->step_key(),
				'title'           => $step->title(),
				'description'     => $step->description(),
				'nav_label'       => $step->nav_label(),
				'sort_order'      => $step->sort_order(),
				'branching_rules' => null === $step->branching_rules()
					? null
					: (string) wp_json_encode( $step->branching_rules() ),
			],
			[ 'id' => $step->id() ],
			[ '%s', '%s', '%s', '%s', '%d', '%s' ],
			[ '%d' ]
		);
		if ( false === $result ) {
			throw new \RuntimeException(
				// phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped -- internal exception, not output.
				'Failed to update Step: ' . (string) $wpdb->last_error
			);
		}
		return (int) $step->id();
	}
}
