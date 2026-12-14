<?php
/**
 * CRUD over the `blakol_cfw_configurations` table.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Database\Repository;
use Blakol\Configurator\Domain\Configuration;
use DateTimeImmutable;
use DateTimeZone;
defined( 'ABSPATH' ) || exit;
// phpcs:disable WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- the plugin's own tables (no WordPress API covers them); FORM reads are cached in Database\Cache.
final class ConfigurationRepository {
	private const DATETIME_FORMAT = 'Y-m-d H:i:s';
	private \wpdb $wpdb;
	private string $table;
	public function __construct( \wpdb $wpdb ) {
		$this->wpdb  = $wpdb;
		$this->table = $wpdb->prefix . 'blakol_cfw_configurations';
	}
	public function find( int $id ): ?Configuration {
		$wpdb = $this->wpdb;
		$row = $wpdb->get_row(
			$wpdb->prepare( 'SELECT * FROM %i WHERE id = %d LIMIT 1', $this->table, $id )
		);
		return null === $row ? null : $this->hydrate( $row );
	}
	public function find_by_uuid( string $uuid ): ?Configuration {
		$wpdb = $this->wpdb;
		$row = $wpdb->get_row(
			$wpdb->prepare( 'SELECT * FROM %i WHERE uuid = %s LIMIT 1', $this->table, $uuid )
		);
		return null === $row ? null : $this->hydrate( $row );
	}
	public function find_by_cart_item_key( string $key ): ?Configuration {
		$wpdb = $this->wpdb;
		$row = $wpdb->get_row(
			$wpdb->prepare(
				'SELECT * FROM %i WHERE cart_item_key = %s LIMIT 1',
				$this->table,
				$key
			)
		);
		return null === $row ? null : $this->hydrate( $row );
	}
	public function find_by_user( int $user_id, string $status = '' ): array {
		$wpdb = $this->wpdb;
		if ( '' === $status ) {
			$rows = $wpdb->get_results(
				$wpdb->prepare(
					'SELECT * FROM %i
					 WHERE user_id = %d
					 ORDER BY updated_at DESC, id DESC',
					$this->table,
					$user_id
				)
			);
		} else {
			$rows = $wpdb->get_results(
				$wpdb->prepare(
					'SELECT * FROM %i
					 WHERE user_id = %d AND status = %s
					 ORDER BY updated_at DESC, id DESC',
					$this->table,
					$user_id,
					$status
				)
			);
		}
		if ( ! is_array( $rows ) ) {
			return [];
		}
		return array_map( [ $this, 'hydrate' ], $rows );
	}
	public function find_by_user_paged( int $user_id, array $statuses, int $page, int $per_page ): array {
		$wpdb = $this->wpdb;
		if ( empty( $statuses ) || $page < 1 || $per_page < 1 ) {
			return array();
		}
		$offset = ( $page - 1 ) * $per_page;
		$rows   = $wpdb->get_results(
			$wpdb->prepare(
				'SELECT * FROM %i WHERE user_id = %d AND status IN (' . implode( ',', array_fill( 0, count( $statuses ), '%s' ) ) . ') ORDER BY id ASC LIMIT %d OFFSET %d',
				array_merge( array( $this->table, $user_id ), array_values( $statuses ), array( $per_page, $offset ) )
			)
		);
		if ( ! is_array( $rows ) ) {
			return array();
		}
		return array_map( array( $this, 'hydrate' ), $rows );
	}
	public function delete_expired_unordered( int $cutoff_days, int $limit, array $statuses ): int {
		$wpdb = $this->wpdb;
		if ( $cutoff_days < 1 || $limit < 1 || empty( $statuses ) ) {
			return 0;
		}
		$cutoff = ( new DateTimeImmutable( 'now', new DateTimeZone( 'UTC' ) ) )
			->modify( '-' . $cutoff_days . ' days' )
			->format( self::DATETIME_FORMAT );
		$result = $wpdb->query(
			$wpdb->prepare(
				'DELETE FROM %i WHERE status IN (' . implode( ',', array_fill( 0, count( $statuses ), '%s' ) ) . ') AND order_item_id IS NULL AND updated_at < %s LIMIT %d',
				array_merge( array( $this->table ), array_values( $statuses ), array( $cutoff, $limit ) )
			)
		);
		return is_int( $result ) ? $result : 0;
	}
	public function delete_expired_drafts( int $cutoff_days, int $limit ): int {
		$wpdb = $this->wpdb;
		if ( $cutoff_days < 1 || $limit < 1 ) {
			return 0;
		}
		$cutoff = ( new DateTimeImmutable( 'now', new DateTimeZone( 'UTC' ) ) )
			->modify( '-' . $cutoff_days . ' days' )
			->format( self::DATETIME_FORMAT );
		$result = $wpdb->query(
			$wpdb->prepare(
				'DELETE FROM %i
				 WHERE status = %s
				 AND order_item_id IS NULL
				 AND updated_at < %s
				 LIMIT %d',
				$this->table,
				Configuration::STATUS_DRAFT,
				$cutoff,
				$limit
			)
		);
		return is_int( $result ) ? $result : 0;
	}
	public function find_by_form_and_status( int $form_id, string $status ): array {
		$wpdb = $this->wpdb;
		$rows = $wpdb->get_results(
			$wpdb->prepare(
				'SELECT * FROM %i
				 WHERE form_id = %d AND status = %s
				 ORDER BY id ASC',
				$this->table,
				$form_id,
				$status
			)
		);
		if ( ! is_array( $rows ) ) {
			return array();
		}
		return array_map( array( $this, 'hydrate' ), $rows );
	}
	public function save( Configuration $config ): int {
		$now_utc = new DateTimeImmutable( 'now', new DateTimeZone( 'UTC' ) );
		$config  = $config->with_updated_at( $now_utc );
		return null === $config->id()
			? $this->insert( $config )
			: $this->update( $config );
	}
	public function attach_to_cart_item( int $config_id, string $cart_item_key ): void {
		$config = $this->find( $config_id );
		if ( null === $config ) {
			return;
		}
		$updated = $config
			->with_cart_item_key( $cart_item_key )
			->with_status( Configuration::STATUS_IN_CART );
		$this->save( $updated );
	}
	public function mark_ordered( int $config_id, int $order_item_id ): void {
		$config = $this->find( $config_id );
		if ( null === $config ) {
			return;
		}
		$updated = $config
			->with_order_item_id( $order_item_id )
			->with_status( Configuration::STATUS_ORDERED );
		$this->save( $updated );
	}
	public function delete( int $id ): bool {
		$wpdb = $this->wpdb;
		$result = $wpdb->delete(
			$this->table,
			[ 'id' => $id ],
			[ '%d' ]
		);
		return is_int( $result ) && $result > 0;
	}
	private function hydrate( object $row ): Configuration {
		$values = json_decode( (string) $row->values_data, true );
		if ( ! is_array( $values ) ) {
			$values = [];
		}
		$breakdown = isset( $row->price_breakdown )
			? json_decode( (string) $row->price_breakdown, true )
			: null;
		if ( ! is_array( $breakdown ) ) {
			$breakdown = [];
		}
		foreach ( $breakdown as $i => $breakdown_row ) {
			if ( is_array( $breakdown_row ) && isset( $breakdown_row['amount'] ) ) {
				$breakdown[ $i ]['amount'] = (float) $breakdown_row['amount'];
			}
		}
		return new Configuration(
			(int) $row->id,
			(string) $row->uuid,
			(int) $row->form_id,
			(int) $row->product_id,
			null === $row->user_id ? null : (int) $row->user_id,
			null === $row->cart_item_key ? null : (string) $row->cart_item_key,
			null === $row->order_item_id ? null : (int) $row->order_item_id,
			$values,
			null === $row->calculated_price ? null : (float) $row->calculated_price,
			(string) $row->status,
			$this->parse_datetime( (string) $row->created_at ),
			$this->parse_datetime( (string) $row->updated_at ),
			$breakdown
		);
	}
	private function insert( Configuration $config ): int {
		$wpdb = $this->wpdb;
		$result = $wpdb->insert(
			$this->table,
			[
				'uuid'             => $config->uuid(),
				'form_id'          => $config->form_id(),
				'product_id'       => $config->product_id(),
				'user_id'          => $config->user_id(),
				'cart_item_key'    => $config->cart_item_key(),
				'order_item_id'    => $config->order_item_id(),
				'values_data'      => (string) wp_json_encode( $config->values_data() ),
				'calculated_price' => $config->calculated_price(),
				'price_breakdown'  => (string) wp_json_encode( $config->price_breakdown() ),
				'status'           => $config->status(),
				'created_at'       => $config->created_at()->format( self::DATETIME_FORMAT ),
				'updated_at'       => $config->updated_at()->format( self::DATETIME_FORMAT ),
			],
			[ '%s', '%d', '%d', '%d', '%s', '%d', '%s', '%f', '%s', '%s', '%s', '%s' ]
		);
		if ( false === $result ) {
			throw new \RuntimeException(
				// phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped -- internal exception, not output.
				'Failed to insert Configuration: ' . (string) $wpdb->last_error
			);
		}
		return (int) $wpdb->insert_id;
	}
	private function update( Configuration $config ): int {
		$wpdb = $this->wpdb;
		$result = $wpdb->update(
			$this->table,
			[
				'user_id'          => $config->user_id(),
				'cart_item_key'    => $config->cart_item_key(),
				'order_item_id'    => $config->order_item_id(),
				'values_data'      => (string) wp_json_encode( $config->values_data() ),
				'calculated_price' => $config->calculated_price(),
				'price_breakdown'  => (string) wp_json_encode( $config->price_breakdown() ),
				'status'           => $config->status(),
				'updated_at'       => $config->updated_at()->format( self::DATETIME_FORMAT ),
			],
			[ 'id' => $config->id() ],
			[ '%d', '%s', '%d', '%s', '%f', '%s', '%s', '%s' ],
			[ '%d' ]
		);
		if ( false === $result ) {
			throw new \RuntimeException(
				// phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped -- internal exception, not output.
				'Failed to update Configuration: ' . (string) $wpdb->last_error
			);
		}
		return (int) $config->id();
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
}
