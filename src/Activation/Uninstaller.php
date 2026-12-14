<?php
/**
 * What deleting the plugin removes.
 *
 * @package Blakol\Configurator\Activation
 */
declare(strict_types=1);
namespace Blakol\Configurator\Activation;
defined( 'ABSPATH' ) || exit;
final class Uninstaller {
	private const TABLES = [
		'blakol_cfw_forms',
		'blakol_cfw_fields',
		'blakol_cfw_steps',
		'blakol_cfw_assignments',
		'blakol_cfw_configurations',
		'blakol_cfw_translations',
	];
	public static function run( string $own_basename, array $events = [] ): void {
		if ( self::other_copy_installed( $own_basename ) ) {
			return;
		}
		foreach ( array_merge( [ 'blakol_cfw_privacy_retention_sweep' ], $events ) as $event ) {
			wp_clear_scheduled_hook( $event );
		}
		$settings = get_option( 'blakol_cfw_settings', [] );
		if ( ! is_array( $settings ) || empty( $settings['remove_data_on_uninstall'] ) ) {
			return;
		}
		global $wpdb;
		foreach ( self::TABLES as $table ) {
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching, WordPress.DB.DirectDatabaseQuery.SchemaChange
			$wpdb->query( $wpdb->prepare( 'DROP TABLE IF EXISTS %i', $wpdb->prefix . $table ) );
		}
		delete_option( 'blakol_cfw_schema_version' );
		delete_option( 'blakol_cfw_settings' );
		delete_option( 'blakol_cfw_guest_upload_dir' );
		delete_metadata( 'user', 0, 'blakol_cfw_upload_dir', '', true );
	}
	private static function other_copy_installed( string $own_basename ): bool {
		if ( ! function_exists( 'get_plugins' ) ) {
			require_once ABSPATH . 'wp-admin/includes/plugin.php';
		}
		foreach ( get_plugins() as $file => $data ) {
			if ( $own_basename !== $file
				&& 'blakol-configurator.php' === basename( $file )
				&& 'blakol-configurator' === ( $data['TextDomain'] ?? '' ) ) {
				return true;
			}
		}
		return false;
	}
}
