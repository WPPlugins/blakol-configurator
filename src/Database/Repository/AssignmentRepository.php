<?php
/**
 * Stores FORM assignments and resolves which FORMs apply to a product.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Database\Repository;
use Blakol\Configurator\Domain\Assignment;
use Blakol\Configurator\Domain\Form;
defined( 'ABSPATH' ) || exit;
// phpcs:disable WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- the plugin's own tables (no WordPress API covers them); FORM reads are cached in Database\Cache.
final class AssignmentRepository {
	private const CONFLICT_PRODUCT_CAP = 200;
	private array $resolution_memo = [];
	private ?array $targets_memo = null;
	private \wpdb $wpdb;
	private FormRepository $forms;
	private string $table;
	private string $forms_table;
	public function __construct( \wpdb $wpdb, FormRepository $forms ) {
		$this->wpdb        = $wpdb;
		$this->forms       = $forms;
		$this->table       = $wpdb->prefix . 'blakol_cfw_assignments';
		$this->forms_table = $wpdb->prefix . 'blakol_cfw_forms';
	}
	public function find( int $id ): ?Assignment {
		$wpdb = $this->wpdb;
		$row = $wpdb->get_row(
			$wpdb->prepare( 'SELECT * FROM %i WHERE id = %d LIMIT 1', $this->table, $id )
		);
		return null === $row ? null : $this->hydrate( $row );
	}
	public function find_by_product( int $product_id ): array {
		$forms = [];
		foreach ( $this->resolution_for_product( $product_id ) as $entry ) {
			$form = $this->forms->find( (int) $entry['form_id'] );
			if ( null !== $form ) {
				$forms[] = $form;
			}
		}
		return $forms;
	}
	public function enabled_targets(): array {
		$wpdb = $this->wpdb;
		if ( null !== $this->targets_memo ) {
			return $this->targets_memo;
		}
		$targets = [
			'all'      => false,
			'product'  => [],
			'category' => [],
			'tag'      => [],
		];
		$rows    = $wpdb->get_results(
			$wpdb->prepare(
				'SELECT a.object_type, a.object_id
				FROM %i a
				INNER JOIN %i f ON f.id = a.form_id AND f.status = %s
				WHERE a.is_enabled = 1',
				$this->table,
				$this->forms_table,
				Form::STATUS_ACTIVE
			)
		);
		foreach ( is_array( $rows ) ? $rows : [] as $row ) {
			$type = (string) $row->object_type;
			if ( Assignment::OBJECT_ALL === $type ) {
				$targets['all'] = true;
			} elseif ( isset( $targets[ $type ] ) && is_array( $targets[ $type ] ) && null !== $row->object_id ) {
				$targets[ $type ][ (int) $row->object_id ] = true;
			}
		}
		$this->targets_memo = $targets;
		return $targets;
	}
	public function resolution_for_product( int $product_id ): array {
		if ( isset( $this->resolution_memo[ $product_id ] ) ) {
			return $this->resolution_memo[ $product_id ];
		}
		$category_ids = $this->term_ids_for_product( $product_id, 'product_cat' );
		$tag_ids      = $this->term_ids_for_product( $product_id, 'product_tag' );
		$rows         = $this->query_resolution_rows( $product_id, $category_ids, $tag_ids );
		$seen    = [];
		$entries = [];
		foreach ( $rows as $row ) {
			$form_id = (int) $row->form_id;
			if ( isset( $seen[ $form_id ] ) ) {
				continue;
			}
			$seen[ $form_id ] = true;
			$entries[]        = [
				'form_id'     => $form_id,
				'object_type' => (string) $row->object_type,
				'object_id'   => null === $row->object_id ? null : (int) $row->object_id,
				'priority'    => (int) $row->priority,
				'specificity' => (int) $row->specificity,
			];
		}
		$this->resolution_memo[ $product_id ] = $entries;
		return $entries;
	}
	public function direct_assignments_for_product( int $product_id ): array {
		$wpdb = $this->wpdb;
		$rows = $wpdb->get_results(
			$wpdb->prepare(
				'SELECT * FROM %i
				 WHERE object_type = %s AND object_id = %d
				 ORDER BY id ASC',
				$this->table,
				Assignment::OBJECT_PRODUCT,
				$product_id
			)
		);
		if ( ! is_array( $rows ) ) {
			return [];
		}
		return array_map( [ $this, 'hydrate' ], $rows );
	}
	public function assignments_for_form( int $form_id ): array {
		$wpdb = $this->wpdb;
		$rows = $wpdb->get_results(
			$wpdb->prepare(
				'SELECT * FROM %i
				 WHERE form_id = %d
				 ORDER BY object_type ASC, object_id ASC',
				$this->table,
				$form_id
			)
		);
		if ( ! is_array( $rows ) ) {
			return [];
		}
		return array_map( [ $this, 'hydrate' ], $rows );
	}
	public function analyse_form_conflicts( int $form_id ): array {
		$product_ids = [];
		$capped      = false;
		foreach ( $this->assignments_for_form( $form_id ) as $assignment ) {
			if ( ! $assignment->is_enabled() ) {
				continue;
			}
			foreach ( $this->products_for_assignment( $assignment ) as $pid ) {
				$product_ids[ $pid ] = true;
				if ( count( $product_ids ) >= self::CONFLICT_PRODUCT_CAP ) {
					$capped = true;
					break 2;
				}
			}
		}
		$ids       = array_map( 'intval', array_keys( $product_ids ) );
		$wins      = 0;
		$conflicts = [];
		foreach ( $ids as $pid ) {
			$entries = $this->resolution_for_product( $pid );
			if ( empty( $entries ) ) {
				continue;
			}
			$winner = (int) $entries[0]['form_id'];
			if ( $winner === $form_id ) {
				++$wins;
			}
			if ( count( $entries ) >= 2 ) {
				$conflicts[] = [
					'product_id' => $pid,
					'entries'    => $entries,
					'winner'     => $winner,
				];
			}
		}
		return [
			'products'               => $conflicts,
			'wins_count'             => $wins,
			'assigned_product_count' => count( $ids ),
			'capped'                 => $capped,
		];
	}
	public function assign(
		int $form_id,
		string $object_type,
		?int $object_id,
		int $priority = 10
	): int {
		$assignment = Assignment::create( $form_id, $object_type, $object_id, $priority );
		return $this->save( $assignment );
	}
	public function unassign( int $assignment_id ): bool {
		$wpdb = $this->wpdb;
		$this->resolution_memo = [];
		$this->targets_memo    = null;
		$result = $wpdb->delete(
			$this->table,
			[ 'id' => $assignment_id ],
			[ '%d' ]
		);
		return is_int( $result ) && $result > 0;
	}
	public function save( Assignment $assignment ): int {
		$this->resolution_memo = [];
		$this->targets_memo    = null;
		return null === $assignment->id()
			? $this->insert( $assignment )
			: $this->update( $assignment );
	}
	private function hydrate( object $row ): Assignment {
		return new Assignment(
			(int) $row->id,
			(int) $row->form_id,
			(string) $row->object_type,
			null === $row->object_id ? null : (int) $row->object_id,
			(int) $row->priority,
			(bool) (int) $row->is_enabled
		);
	}
	private function query_resolution_rows( int $product_id, array $category_ids, array $tag_ids ): array {
		$wpdb = $this->wpdb;
		$category_ids = empty( $category_ids ) ? [ 0 ] : array_map( 'intval', array_values( $category_ids ) );
		$tag_ids      = empty( $tag_ids ) ? [ 0 ] : array_map( 'intval', array_values( $tag_ids ) );
		$rows = $wpdb->get_results(
			$wpdb->prepare(
				"SELECT a.form_id, a.object_type, a.object_id, a.priority, a.id,
					CASE a.object_type
						WHEN 'product'  THEN 0
						WHEN 'category' THEN 1
						WHEN 'tag'      THEN 2
						WHEN 'all'      THEN 3
						ELSE 99 END AS specificity
				FROM %i a
				INNER JOIN %i f ON f.id = a.form_id AND f.status = %s
				WHERE a.is_enabled = 1 AND (
					( a.object_type = %s AND a.object_id = %d )
					OR ( a.object_type = %s AND a.object_id IN (" . implode( ',', array_fill( 0, count( $category_ids ), '%d' ) ) . ') )
					OR ( a.object_type = %s AND a.object_id IN (' . implode( ',', array_fill( 0, count( $tag_ids ), '%d' ) ) . ') )
					OR ( a.object_type = %s AND a.object_id IS NULL )
				)
				ORDER BY specificity ASC, a.priority DESC, a.id ASC',
				array_merge(
					[ $this->table, $this->forms_table, Form::STATUS_ACTIVE, Assignment::OBJECT_PRODUCT, $product_id, Assignment::OBJECT_CATEGORY ],
					$category_ids,
					[ Assignment::OBJECT_TAG ],
					$tag_ids,
					[ Assignment::OBJECT_ALL ]
				)
			)
		);
		return is_array( $rows ) ? $rows : [];
	}
	private function products_for_assignment( Assignment $assignment ): array {
		$object_id = $assignment->object_id();
		switch ( $assignment->object_type() ) {
			case Assignment::OBJECT_PRODUCT:
				return null === $object_id ? [] : [ $object_id ];
			case Assignment::OBJECT_CATEGORY:
				return $this->products_in_term( $object_id, 'product_cat' );
			case Assignment::OBJECT_TAG:
				return $this->products_in_term( $object_id, 'product_tag' );
			case Assignment::OBJECT_ALL:
				return $this->query_products( [] );
			default:
				return [];
		}
	}
	private function products_in_term( ?int $term_id, string $taxonomy ): array {
		if ( null === $term_id ) {
			return [];
		}
		$term = get_term( $term_id, $taxonomy );
		if ( ! $term instanceof \WP_Term ) {
			return [];
		}
		$key = 'product_cat' === $taxonomy ? 'category' : 'tag';
		return $this->query_products( [ $key => [ $term->slug ] ] );
	}
	private function query_products( array $args ): array {
		if ( ! function_exists( 'wc_get_products' ) ) {
			return [];
		}
		$ids = wc_get_products(
			array_merge(
				[
					'status' => 'publish',
					'limit'  => self::CONFLICT_PRODUCT_CAP,
					'return' => 'ids',
				],
				$args
			)
		);
		return is_array( $ids ) ? array_map( 'intval', $ids ) : [];
	}
	private function term_ids_for_product( int $product_id, string $taxonomy ): array {
		$terms = wp_get_post_terms( $product_id, $taxonomy, [ 'fields' => 'ids' ] );
		if ( is_wp_error( $terms ) || ! is_array( $terms ) ) {
			return [];
		}
		return array_map( 'intval', $terms );
	}
	private function insert( Assignment $assignment ): int {
		$wpdb = $this->wpdb;
		$result = $wpdb->insert(
			$this->table,
			[
				'form_id'     => $assignment->form_id(),
				'object_type' => $assignment->object_type(),
				'object_id'   => $assignment->object_id(),
				'priority'    => $assignment->priority(),
				'is_enabled'  => $assignment->is_enabled() ? 1 : 0,
			],
			[ '%d', '%s', '%d', '%d', '%d' ]
		);
		if ( false === $result ) {
			throw new \RuntimeException(
				// phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped -- internal exception, not output.
				'Failed to insert Assignment: ' . (string) $wpdb->last_error
			);
		}
		return (int) $wpdb->insert_id;
	}
	private function update( Assignment $assignment ): int {
		$wpdb = $this->wpdb;
		$result = $wpdb->update(
			$this->table,
			[
				'object_type' => $assignment->object_type(),
				'object_id'   => $assignment->object_id(),
				'priority'    => $assignment->priority(),
				'is_enabled'  => $assignment->is_enabled() ? 1 : 0,
			],
			[ 'id' => $assignment->id() ],
			[ '%s', '%d', '%d', '%d' ],
			[ '%d' ]
		);
		if ( false === $result ) {
			throw new \RuntimeException(
				// phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped -- internal exception, not output.
				'Failed to update Assignment: ' . (string) $wpdb->last_error
			);
		}
		return (int) $assignment->id();
	}
}
