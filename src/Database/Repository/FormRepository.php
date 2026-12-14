<?php
/**
 * CRUD over the `blakol_cfw_forms` table.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Database\Repository;
use Blakol\Configurator\Database\Cache;
use Blakol\Configurator\Domain\Form;
use DateTimeImmutable;
use DateTimeZone;
defined( 'ABSPATH' ) || exit;
// phpcs:disable WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- the plugin's own tables (no WordPress API covers them); FORM reads are cached in Database\Cache.
final class FormRepository {
	private const DEFAULT_LIMIT = 100;
	private const DATETIME_FORMAT = 'Y-m-d H:i:s';
	private \wpdb $wpdb;
	private Cache $cache;
	private string $table;
	public function __construct( \wpdb $wpdb, Cache $cache ) {
		$this->wpdb  = $wpdb;
		$this->cache = $cache;
		$this->table = $wpdb->prefix . 'blakol_cfw_forms';
	}
	public function find( int $id ): ?Form {
		return $this->cache->get(
			"form:{$id}",
			function () use ( $id ): ?Form {
				$wpdb = $this->wpdb;
				$row = $wpdb->get_row(
					$wpdb->prepare( 'SELECT * FROM %i WHERE id = %d LIMIT 1', $this->table, $id )
				);
				return null === $row ? null : $this->hydrate( $row );
			}
		);
	}
	public function find_by_uuid( string $uuid ): ?Form {
		$id = $this->cache->get(
			"form:uuid:{$uuid}",
			function () use ( $uuid ): ?int {
				$wpdb = $this->wpdb;
				$id_value = $wpdb->get_var(
					$wpdb->prepare(
						'SELECT id FROM %i WHERE uuid = %s LIMIT 1',
						$this->table,
						$uuid
					)
				);
				return null === $id_value ? null : (int) $id_value;
			}
		);
		return null === $id ? null : $this->find( $id );
	}
	public function find_by_slug( string $slug ): ?Form {
		if ( '' === $slug ) {
			return null;
		}
		$id = $this->cache->get(
			"form:slug:{$slug}",
			function () use ( $slug ): ?int {
				$wpdb = $this->wpdb;
				$id_value = $wpdb->get_var(
					$wpdb->prepare(
						'SELECT id FROM %i WHERE slug = %s LIMIT 1',
						$this->table,
						$slug
					)
				);
				return null === $id_value ? null : (int) $id_value;
			}
		);
		return null === $id ? null : $this->find( $id );
	}
	public function all( array $args = [] ): array {
		$wpdb = $this->wpdb;
		$status  = isset( $args['status'] ) ? (string) $args['status'] : null;
		$limit   = isset( $args['limit'] ) ? max( 1, (int) $args['limit'] ) : self::DEFAULT_LIMIT;
		$offset  = isset( $args['offset'] ) ? max( 0, (int) $args['offset'] ) : 0;
		$orderby = $this->sanitize_orderby( $args['orderby'] ?? 'updated_at' );
		$order   = $this->sanitize_order( $args['order'] ?? 'DESC' );
		$filtered = null === $status ? 0 : 1;
		$status   = $status ?? '';
		$rows = 'ASC' === $order
			? $wpdb->get_results(
				$wpdb->prepare(
					'SELECT * FROM %i WHERE ( %d = 0 OR status = %s ) ORDER BY %i ASC LIMIT %d OFFSET %d',
					$this->table,
					$filtered,
					$status,
					$orderby,
					$limit,
					$offset
				)
			)
			: $wpdb->get_results(
				$wpdb->prepare(
					'SELECT * FROM %i WHERE ( %d = 0 OR status = %s ) ORDER BY %i DESC LIMIT %d OFFSET %d',
					$this->table,
					$filtered,
					$status,
					$orderby,
					$limit,
					$offset
				)
			);
		if ( ! is_array( $rows ) ) {
			return [];
		}
		return array_map( [ $this, 'hydrate' ], $rows );
	}
	public function count( array $args = [] ): int {
		$wpdb = $this->wpdb;
		$status = isset( $args['status'] ) ? (string) $args['status'] : null;
		if ( null === $status ) {
			return (int) $wpdb->get_var( $wpdb->prepare( 'SELECT COUNT(*) FROM %i', $this->table ) );
		}
		return (int) $wpdb->get_var(
			$wpdb->prepare( 'SELECT COUNT(*) FROM %i WHERE status = %s', $this->table, $status )
		);
	}
	public function save( Form $form ): int {
		$now_utc       = new DateTimeImmutable( 'now', new DateTimeZone( 'UTC' ) );
		$previous_uuid = $form->uuid();
		$form          = $this->normalize_legacy_multistep( $form )
			->with_bumped_version()
			->with_updated_at( $now_utc );
		$id = null === $form->id()
			? $this->insert( $form )
			: $this->update( $form );
		$this->cache->forget( "form:{$id}" );
		$this->cache->forget( "form:uuid:{$previous_uuid}" );
		if ( $form->uuid() !== $previous_uuid ) {
			$this->cache->forget( "form:uuid:{$form->uuid()}" );
		}
		$this->cache->forget( "form:slug:{$form->slug()}" );
		return $id;
	}
	public function bump_version( int $form_id ): bool {
		$wpdb = $this->wpdb;
		$now_utc = ( new DateTimeImmutable( 'now', new DateTimeZone( 'UTC' ) ) )
			->format( self::DATETIME_FORMAT );
		$result = $wpdb->query(
			$wpdb->prepare(
				'UPDATE %i SET version = version + 1, updated_at = %s WHERE id = %d',
				$this->table,
				$now_utc,
				$form_id
			)
		);
		$bumped = is_int( $result ) && $result > 0;
		if ( $bumped ) {
			$this->cache->forget( "form:{$form_id}" );
		}
		return $bumped;
	}
	public function delete( int $id ): bool {
		$wpdb = $this->wpdb;
		$existing = $this->find( $id );
		$result = $wpdb->delete(
			$this->table,
			[ 'id' => $id ],
			[ '%d' ]
		);
		$deleted = is_int( $result ) && $result > 0;
		if ( $deleted ) {
			$this->cache->forget( "form:{$id}" );
			if ( null !== $existing ) {
				$this->cache->forget( "form:uuid:{$existing->uuid()}" );
			}
		}
		return $deleted;
	}
	private function normalize_legacy_multistep( Form $form ): Form {
		if ( Form::DISPLAY_MULTISTEP !== $form->display_mode() ) {
			return $form;
		}
		$settings                 = $form->settings();
		$settings['is_multistep'] = true;
		return $form
			->with_display_mode( Form::DISPLAY_EMBEDDED )
			->with_settings( $settings );
	}
	private function hydrate( object $row ): Form {
		$settings = json_decode( (string) $row->settings, true );
		if ( ! is_array( $settings ) ) {
			$settings = [];
		}
		return new Form(
			(int) $row->id,
			(string) $row->uuid,
			(string) $row->name,
			(string) $row->slug,
			(string) $row->status,
			(string) $row->display_mode,
			$settings,
			(int) $row->version,
			null === $row->author_id ? null : (int) $row->author_id,
			$this->parse_datetime( (string) $row->created_at ),
			$this->parse_datetime( (string) $row->updated_at )
		);
	}
	private function insert( Form $form ): int {
		$wpdb = $this->wpdb;
		$result = $wpdb->insert(
			$this->table,
			[
				'uuid'         => $form->uuid(),
				'name'         => $form->name(),
				'slug'         => $form->slug(),
				'status'       => $form->status(),
				'display_mode' => $form->display_mode(),
				'settings'     => (string) wp_json_encode( $form->settings() ),
				'version'      => $form->version(),
				'author_id'    => $form->author_id(),
				'created_at'   => $form->created_at()->format( self::DATETIME_FORMAT ),
				'updated_at'   => $form->updated_at()->format( self::DATETIME_FORMAT ),
			],
			[ '%s', '%s', '%s', '%s', '%s', '%s', '%d', '%d', '%s', '%s' ]
		);
		if ( false === $result ) {
			throw new \RuntimeException(
				// phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped -- internal exception, not output.
				'Failed to insert FORM: ' . (string) $wpdb->last_error
			);
		}
		return (int) $wpdb->insert_id;
	}
	private function update( Form $form ): int {
		$wpdb = $this->wpdb;
		$result = $wpdb->update(
			$this->table,
			[
				'uuid'         => $form->uuid(),
				'name'         => $form->name(),
				'slug'         => $form->slug(),
				'status'       => $form->status(),
				'display_mode' => $form->display_mode(),
				'settings'     => (string) wp_json_encode( $form->settings() ),
				'version'      => $form->version(),
				'author_id'    => $form->author_id(),
				'updated_at'   => $form->updated_at()->format( self::DATETIME_FORMAT ),
			],
			[ 'id' => $form->id() ],
			[ '%s', '%s', '%s', '%s', '%s', '%s', '%d', '%d', '%s' ],
			[ '%d' ]
		);
		if ( false === $result ) {
			throw new \RuntimeException(
				// phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped -- internal exception, not output.
				'Failed to update FORM: ' . (string) $wpdb->last_error
			);
		}
		return (int) $form->id();
	}
	private function parse_datetime( string $value ): DateTimeImmutable {
		$dt = DateTimeImmutable::createFromFormat(
			self::DATETIME_FORMAT,
			$value,
			new DateTimeZone( 'UTC' )
		);
		return $dt instanceof DateTimeImmutable
			? $dt
			: new DateTimeImmutable( '@0', new DateTimeZone( 'UTC' ) );
	}
	private function sanitize_orderby( $value ): string {
		$allowed = [ 'id', 'name', 'slug', 'status', 'version', 'created_at', 'updated_at' ];
		return in_array( $value, $allowed, true ) ? (string) $value : 'updated_at';
	}
	private function sanitize_order( $value ): string {
		$normalised = strtoupper( (string) $value );
		return 'ASC' === $normalised ? 'ASC' : 'DESC';
	}
}
