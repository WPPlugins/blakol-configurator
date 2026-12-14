<?php
/**
 * Edit lock that lets one builder window edit a FORM at a time.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Forms;
defined( 'ABSPATH' ) || exit;
final class FormLock {
	public const DEFAULT_WINDOW = 150;
	public const MIN_WINDOW = 90;
	public const MAX_LEFT = 20;
	private $read;
	private $write;
	private $erase;
	private $clock;
	public function __construct( ?callable $read = null, ?callable $write = null, ?callable $erase = null, ?callable $clock = null ) {
		$this->read  = $read ?? static function ( string $key ) {
			return get_transient( $key );
		};
		$this->write = $write ?? static function ( string $key, array $lock, int $ttl ): void {
			set_transient( $key, $lock, $ttl );
		};
		$this->erase = $erase ?? static function ( string $key ): void {
			delete_transient( $key );
		};
		$this->clock = $clock ?? static function (): int {
			return time();
		};
	}
	public static function key( int $form_id ): string {
		return 'blakol_cfw_form_lock_' . $form_id;
	}
	public function window_seconds(): int {
		$seconds = (int) apply_filters( 'blakol_cfw_form_lock_window', self::DEFAULT_WINDOW );
		return max( self::MIN_WINDOW, $seconds );
	}
	public function current( int $form_id ): ?array {
		$raw = ( $this->read )( self::key( $form_id ) );
		if ( ! is_array( $raw ) || ! isset( $raw['window'], $raw['time'] ) || '' === (string) $raw['window'] ) {
			return null;
		}
		if ( (int) $raw['time'] + $this->window_seconds() < ( $this->clock )() ) {
			return null;
		}
		return [
			'user'   => (int) ( $raw['user'] ?? 0 ),
			'window' => (string) $raw['window'],
			'time'   => (int) $raw['time'],
			'dirty'  => ! empty( $raw['dirty'] ),
		];
	}
	public function holder( int $form_id, int $user_id, array $left ): ?array {
		$lock = $this->current( $form_id );
		if ( null !== $lock && $lock['user'] === $user_id && in_array( $lock['window'], $left, true ) ) {
			return null;
		}
		return $lock;
	}
	public static function left_windows( $raw ): array {
		if ( ! is_string( $raw ) || '' === $raw ) {
			return [];
		}
		$ids = array_filter(
			array_map( 'sanitize_key', explode( ',', $raw ) ),
			static fn( string $id ): bool => '' !== $id
		);
		return array_slice( array_values( array_unique( $ids ) ), 0, self::MAX_LEFT );
	}
	public function claim( int $form_id, int $user_id, string $window, bool $dirty, bool $take_over, array $left = [] ): array {
		$lock = $this->holder( $form_id, $user_id, $left );
		if ( null !== $lock && $lock['window'] !== $window && ! $take_over ) {
			return [
				'held'   => false,
				'holder' => $lock,
			];
		}
		( $this->write )(
			self::key( $form_id ),
			[
				'user'   => $user_id,
				'window' => $window,
				'time'   => ( $this->clock )(),
				'dirty'  => $dirty,
			],
			$this->window_seconds() * 2
		);
		return [
			'held'   => true,
			'holder' => null,
		];
	}
	public function describe( array $lock ): array {
		$user = $lock['user'] > 0 ? get_userdata( $lock['user'] ) : false;
		return [
			'name'  => $user ? (string) $user->display_name : __( 'Another user', 'blakol-configurator' ),
			'self'  => get_current_user_id() === $lock['user'],
			'dirty' => $lock['dirty'],
		];
	}
	public function release( int $form_id, string $window ): bool {
		$lock = $this->current( $form_id );
		if ( null === $lock || $lock['window'] !== $window ) {
			return false;
		}
		( $this->erase )( self::key( $form_id ) );
		return true;
	}
}
