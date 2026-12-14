<?php
/**
 * Migration 005: adds the `price_breakdown` column to `blakol_cfw_configurations`.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
defined( 'ABSPATH' ) || exit;
// phpcs:disable WordPress.DB.DirectDatabaseQuery -- a one-time migration of this plugin's own tables;
return static function ( \wpdb $wpdb ): void {
	$table = $wpdb->prefix . 'blakol_cfw_configurations';
	$existing = $wpdb->get_var(
		$wpdb->prepare(
			'SHOW COLUMNS FROM %i LIKE %s',
			$table,
			'price_breakdown'
		)
	);
	if ( null !== $existing && '' !== $existing ) {
		return;
	}
	$wpdb->query( $wpdb->prepare( 'ALTER TABLE %i ADD COLUMN price_breakdown LONGTEXT NULL AFTER calculated_price', $table ) );
};
