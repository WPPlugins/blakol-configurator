<?php
/**
 * Migration 001: creates the six custom tables.
 *
 * The dbDelta() function is strict about formatting:
 *   - Each column declaration on its own line.
 *   - Two spaces between `PRIMARY KEY` and `(id)`.
 *   - Keywords UPPERCASE.
 *   - `KEY`, not `INDEX`.
 *   - No `IF NOT EXISTS` — dbDelta handles existence checks.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
defined( 'ABSPATH' ) || exit;
return static function ( \wpdb $wpdb ): void {
	require_once ABSPATH . 'wp-admin/includes/upgrade.php';
	$charset_collate = $wpdb->get_charset_collate();
	$prefix          = $wpdb->prefix;
	dbDelta(
		"CREATE TABLE {$prefix}blakol_cfw_forms (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			uuid CHAR(36) NOT NULL,
			name VARCHAR(255) NOT NULL,
			slug VARCHAR(200) NOT NULL,
			status VARCHAR(20) NOT NULL DEFAULT 'draft',
			display_mode VARCHAR(20) NOT NULL DEFAULT 'embedded',
			settings LONGTEXT NOT NULL,
			version INT UNSIGNED NOT NULL DEFAULT 1,
			author_id BIGINT UNSIGNED DEFAULT NULL,
			created_at DATETIME NOT NULL,
			updated_at DATETIME NOT NULL,
			PRIMARY KEY  (id),
			UNIQUE KEY uuid (uuid),
			KEY status (status),
			KEY slug (slug)
		) ENGINE=InnoDB {$charset_collate};"
	);
	dbDelta(
		"CREATE TABLE {$prefix}blakol_cfw_fields (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			form_id BIGINT UNSIGNED NOT NULL,
			parent_field_id BIGINT UNSIGNED DEFAULT NULL,
			step_id BIGINT UNSIGNED DEFAULT NULL,
			field_key VARCHAR(100) NOT NULL,
			field_type VARCHAR(50) NOT NULL,
			label VARCHAR(500) DEFAULT NULL,
			placeholder VARCHAR(500) DEFAULT NULL,
			help_text TEXT,
			is_required TINYINT(1) NOT NULL DEFAULT 0,
			sort_order INT NOT NULL DEFAULT 0,
			config LONGTEXT NOT NULL,
			pricing LONGTEXT,
			conditions LONGTEXT,
			PRIMARY KEY  (id),
			KEY form_id (form_id),
			KEY field_key (form_id, field_key),
			KEY parent_field_id (parent_field_id)
		) ENGINE=InnoDB {$charset_collate};"
	);
	dbDelta(
		"CREATE TABLE {$prefix}blakol_cfw_steps (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			form_id BIGINT UNSIGNED NOT NULL,
			step_key VARCHAR(100) NOT NULL,
			title VARCHAR(255) DEFAULT NULL,
			description TEXT,
			sort_order INT NOT NULL DEFAULT 0,
			branching_rules LONGTEXT,
			PRIMARY KEY  (id),
			KEY form_id (form_id)
		) ENGINE=InnoDB {$charset_collate};"
	);
	dbDelta(
		"CREATE TABLE {$prefix}blakol_cfw_assignments (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			form_id BIGINT UNSIGNED NOT NULL,
			object_type VARCHAR(20) NOT NULL,
			object_id BIGINT UNSIGNED DEFAULT NULL,
			priority INT NOT NULL DEFAULT 10,
			is_enabled TINYINT(1) NOT NULL DEFAULT 1,
			PRIMARY KEY  (id),
			KEY object_lookup (object_type, object_id, is_enabled),
			KEY form_id (form_id)
		) ENGINE=InnoDB {$charset_collate};"
	);
	dbDelta(
		"CREATE TABLE {$prefix}blakol_cfw_configurations (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			uuid CHAR(36) NOT NULL,
			form_id BIGINT UNSIGNED NOT NULL,
			product_id BIGINT UNSIGNED NOT NULL,
			user_id BIGINT UNSIGNED DEFAULT NULL,
			cart_item_key VARCHAR(64) DEFAULT NULL,
			order_item_id BIGINT UNSIGNED DEFAULT NULL,
			values_data LONGTEXT NOT NULL,
			calculated_price DECIMAL(20, 6) DEFAULT NULL,
			status VARCHAR(20) NOT NULL DEFAULT 'draft',
			created_at DATETIME NOT NULL,
			updated_at DATETIME NOT NULL,
			PRIMARY KEY  (id),
			UNIQUE KEY uuid (uuid),
			KEY user_id (user_id),
			KEY cart_item_key (cart_item_key),
			KEY order_item_id (order_item_id),
			KEY status_user (status, user_id)
		) ENGINE=InnoDB {$charset_collate};"
	);
	dbDelta(
		"CREATE TABLE {$prefix}blakol_cfw_translations (
			id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
			object_type VARCHAR(30) NOT NULL,
			object_id BIGINT UNSIGNED NOT NULL,
			object_key VARCHAR(100) DEFAULT NULL,
			language_code VARCHAR(10) NOT NULL,
			translated_value LONGTEXT NOT NULL,
			is_machine_translated TINYINT(1) NOT NULL DEFAULT 0,
			needs_review TINYINT(1) NOT NULL DEFAULT 0,
			updated_at DATETIME NOT NULL,
			PRIMARY KEY  (id),
			UNIQUE KEY translation_lookup (object_type, object_id, object_key, language_code),
			KEY language_review (language_code, needs_review)
		) ENGINE=InnoDB {$charset_collate};"
	);
};
