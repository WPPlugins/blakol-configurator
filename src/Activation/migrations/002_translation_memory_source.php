<?php
/**
 * Migration 002: adds the `source_string` column to `blakol_cfw_translations`
 * for the translation memory.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
defined( 'ABSPATH' ) || exit;
// phpcs:disable WordPress.DB.DirectDatabaseQuery -- a one-time migration of this plugin's own tables;
return static function ( \wpdb $wpdb ): void {
	$table = $wpdb->prefix . 'blakol_cfw_translations';
	$existing = $wpdb->get_var(
		$wpdb->prepare(
			'SHOW COLUMNS FROM %i LIKE %s',
			$table,
			'source_string'
		)
	);
	if ( null !== $existing && '' !== $existing ) {
		return;
	}
	$wpdb->query( $wpdb->prepare( 'ALTER TABLE %i ADD COLUMN source_string LONGTEXT NULL AFTER translated_value', $table ) );
	$wpdb->query( $wpdb->prepare( 'ALTER TABLE %i ADD KEY source_lookup ( source_string(191), language_code )', $table ) );
};
