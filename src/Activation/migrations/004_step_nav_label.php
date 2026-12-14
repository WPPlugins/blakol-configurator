<?php
/**
 * Migration 004: adds the `nav_label` column to `blakol_cfw_steps`.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
defined( 'ABSPATH' ) || exit;
// phpcs:disable WordPress.DB.DirectDatabaseQuery -- a one-time migration of this plugin's own tables;
return static function ( \wpdb $wpdb ): void {
	$table = $wpdb->prefix . 'blakol_cfw_steps';
	$existing = $wpdb->get_var(
		$wpdb->prepare(
			'SHOW COLUMNS FROM %i LIKE %s',
			$table,
			'nav_label'
		)
	);
	if ( null !== $existing && '' !== $existing ) {
		return;
	}
	$wpdb->query( $wpdb->prepare( 'ALTER TABLE %i ADD COLUMN nav_label VARCHAR(255) NULL AFTER title', $table ) );
};
