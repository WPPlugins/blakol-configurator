<?php
/**
 * The plugin's global functions: the bootstrap, the dependency notices and
 * the public `blakol_cfw_register_*()` functions, which refuse every call
 * (each says why below).
 *
 * They live outside the main plugin file because PHP declares a file's
 * functions as soon as it reads the file. Loaded from here, they are
 * declared only after the main file has checked that no other copy of the
 * plugin is active, which avoids a "cannot redeclare" error.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
defined( 'ABSPATH' ) || exit;
function blakol_cfw_bootstrap(): void {
	if ( version_compare( PHP_VERSION, '7.4', '<' ) ) {
		add_action( 'admin_notices', 'blakol_cfw_notice_php_version' );
		return;
	}
	global $wp_version;
	if ( version_compare( $wp_version, '7.0', '<' ) ) {
		add_action( 'admin_notices', 'blakol_cfw_notice_wp_version' );
		return;
	}
	if ( ! class_exists( 'WooCommerce' ) ) {
		add_action( 'admin_notices', 'blakol_cfw_notice_woocommerce_missing' );
		return;
	}
	if ( defined( 'WC_VERSION' ) && version_compare( WC_VERSION, '11.2', '<' ) ) {
		add_action( 'admin_notices', 'blakol_cfw_notice_woocommerce_version' );
		return;
	}
	if ( ! class_exists( '\\Blakol\\Configurator\\Plugin' ) ) {
		add_action( 'admin_notices', 'blakol_cfw_notice_autoload_missing' );
		return;
	}
	\Blakol\Configurator\Plugin::instance()->boot();
}
function blakol_cfw_print_notice( string $message ): void {
	if ( ! current_user_can( 'activate_plugins' ) ) {
		return;
	}
	printf( '<div class="notice notice-error"><p>%s</p></div>', wp_kses_post( $message ) );
}
function blakol_cfw_notice_php_version(): void {
	blakol_cfw_print_notice(
		sprintf(
			/* translators: 1: required PHP version, 2: current PHP version */
			esc_html__( 'Blakol Configurator requires PHP %1$s or later. You are running PHP %2$s.', 'blakol-configurator' ),
			'7.4',
			esc_html( PHP_VERSION )
		)
	);
}
function blakol_cfw_notice_wp_version(): void {
	global $wp_version;
	blakol_cfw_print_notice(
		sprintf(
			/* translators: 1: required WP version, 2: current WP version */
			esc_html__( 'Blakol Configurator requires WordPress %1$s or later. You are running WordPress %2$s.', 'blakol-configurator' ),
			'7.0',
			esc_html( $wp_version )
		)
	);
}
function blakol_cfw_notice_woocommerce_missing(): void {
	blakol_cfw_print_notice(
		sprintf(
			/* translators: %s: required WooCommerce version */
			esc_html__( 'Blakol Configurator requires WooCommerce %s or later to be installed and active.', 'blakol-configurator' ),
			'11.2'
		)
	);
}
function blakol_cfw_notice_woocommerce_version(): void {
	blakol_cfw_print_notice(
		sprintf(
			/* translators: 1: required WooCommerce version, 2: current WooCommerce version */
			esc_html__( 'Blakol Configurator requires WooCommerce %1$s or later. You are running WooCommerce %2$s.', 'blakol-configurator' ),
			'11.2',
			esc_html( defined( 'WC_VERSION' ) ? (string) WC_VERSION : '?' )
		)
	);
}
function blakol_cfw_notice_autoload_missing(): void {
	blakol_cfw_print_notice(
		esc_html__( 'Blakol Configurator cannot start: some of its files are missing. Delete the plugin and install it again. (Running it from the source code? Run "composer install" in the plugin folder.)', 'blakol-configurator' )
	);
}
function blakol_cfw_register_field_type( string $type, array $args ): bool {
	unset( $args );
	_doing_it_wrong(
		__FUNCTION__,
		esc_html(
			sprintf(
				/* translators: %s: the field-type id that was not registered */
				__( 'Field type "%s" was not registered: Blakol Configurator does not support custom field types, because the product page cannot show them.', 'blakol-configurator' ),
				$type
			)
		),
		'1.0.0'
	);
	return false;
}
function blakol_cfw_register_condition_operator( string $operator, array $args ): bool {
	unset( $args );
	_doing_it_wrong(
		__FUNCTION__,
		esc_html(
			sprintf(
				/* translators: %s: the condition-operator id that was not registered */
				__( 'Condition operator "%s" was not registered: Blakol Configurator does not support custom condition operators, because the FORM editor and the product page cannot use them.', 'blakol-configurator' ),
				$operator
			)
		),
		'1.0.0'
	);
	return false;
}
function blakol_cfw_register_display_mode( string $mode, array $args ): bool {
	unset( $args );
	_doing_it_wrong(
		__FUNCTION__,
		esc_html(
			sprintf(
				/* translators: %s: the display-mode id that was not registered */
				__( 'Display mode "%s" was not registered: Blakol Configurator does not support custom display modes, because a FORM cannot be set to them.', 'blakol-configurator' ),
				$mode
			)
		),
		'1.0.0'
	);
	return false;
}
