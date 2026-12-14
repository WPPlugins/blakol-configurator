<?php
/**
 * Thin wrapper over the WordPress object cache.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Database;
defined( 'ABSPATH' ) || exit;
final class Cache {
	public const GROUP = 'blakol-cfw';
	private static bool $held = false;
	public static function hold( bool $hold ): void {
		self::$held = $hold;
	}
	public function get( string $key, callable $loader, int $ttl = HOUR_IN_SECONDS ) {
		if ( self::$held ) {
			return $loader();
		}
		$found  = false;
		$cached = wp_cache_get( $key, self::GROUP, false, $found );
		if ( true === $found ) {
			return $cached;
		}
		$value = $loader();
		wp_cache_set( $key, $value, self::GROUP, $ttl );
		return $value;
	}
	public function forget( string $key ): void {
		wp_cache_delete( $key, self::GROUP );
	}
	public function forget_group( string $pattern = '' ): void {
		unset( $pattern );
		if ( function_exists( 'wp_cache_flush_group' ) ) {
			wp_cache_flush_group( self::GROUP );
		}
	}
}
