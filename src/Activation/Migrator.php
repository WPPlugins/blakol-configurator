<?php
/**
 * Schema migration runner.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Activation;
defined( 'ABSPATH' ) || exit;
final class Migrator {
	public const OPTION_KEY = 'blakol_cfw_schema_version';
	private \wpdb $wpdb;
	private string $migrations_path;
	public function __construct( \wpdb $wpdb, string $migrations_path ) {
		$this->wpdb            = $wpdb;
		$this->migrations_path = rtrim( $migrations_path, '/\\' );
	}
	public function run(): void {
		$current_version = $this->current_version();
		$migrations      = $this->discover_migrations();
		foreach ( $migrations as $version => $file ) {
			if ( $version <= $current_version ) {
				continue;
			}
			$migration = require $file;
			if ( ! is_callable( $migration ) ) {
				continue;
			}
			$migration( $this->wpdb );
			update_option( self::OPTION_KEY, $version, false );
			$current_version = $version;
		}
	}
	public function current_version(): int {
		return (int) get_option( self::OPTION_KEY, 0 );
	}
	public function latest_available_version(): int {
		$migrations = $this->discover_migrations();
		if ( empty( $migrations ) ) {
			return 0;
		}
		return (int) max( array_keys( $migrations ) );
	}
	private function discover_migrations(): array {
		$pattern = $this->migrations_path . DIRECTORY_SEPARATOR . '[0-9]*.php';
		$files   = glob( $pattern );
		if ( ! is_array( $files ) ) {
			return [];
		}
		$migrations = [];
		foreach ( $files as $file ) {
			$base = basename( $file );
			if ( preg_match( '/^(\d+)_/', $base, $matches ) ) {
				$migrations[ (int) $matches[1] ] = $file;
			}
		}
		ksort( $migrations );
		return $migrations;
	}
}
