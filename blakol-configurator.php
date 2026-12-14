<?php
/**
 * Plugin Name:       Blakol Configurator – Product Options for WooCommerce
 * Description:       Build product customization forms for WooCommerce — text fields, choices, image uploads, multistep wizards — with conditional logic, extra prices, and a developer-friendly API.
 * Version:           1.0.0
 * Requires at least: 7.0
 * Requires PHP:      7.4
 * Author:            Blakol
 * Author URI:        https://blakol.eu/
 * License:           GPL v2 or later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       blakol-configurator
 * Domain Path:       /languages
 * WC requires at least: 11.2
 * WC tested up to:   11.3
 * Requires Plugins:  woocommerce
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
defined( 'ABSPATH' ) || exit;
if ( defined( 'BLAKOL_CFW_PLUGIN_FILE' ) ) {
	register_activation_hook(
		__FILE__,
		static function (): void {
			wp_die(
				esc_html__( 'Another copy of Blakol Configurator is already active, so this one was not activated. Deactivate the other copy first to use this one.', 'blakol-configurator' ),
				esc_html__( 'Plugin not activated', 'blakol-configurator' ),
				[ 'back_link' => true ]
			);
		}
	);
	return;
}
define( 'BLAKOL_CFW_PLUGIN_FILE', __FILE__ );
define( 'BLAKOL_CFW_PLUGIN_DIR', plugin_dir_path( __FILE__ ) );
define( 'BLAKOL_CFW_PLUGIN_URL', plugin_dir_url( __FILE__ ) );
define( 'BLAKOL_CFW_VERSION', '1.0.0' );
if ( file_exists( BLAKOL_CFW_PLUGIN_DIR . 'vendor/autoload.php' ) ) {
	require_once BLAKOL_CFW_PLUGIN_DIR . 'vendor/autoload.php';
}
register_activation_hook(
	BLAKOL_CFW_PLUGIN_FILE,
	[ \Blakol\Configurator\Activation\Installer::class, 'activate' ]
);
register_deactivation_hook(
	BLAKOL_CFW_PLUGIN_FILE,
	[ \Blakol\Configurator\Activation\Installer::class, 'deactivate' ]
);
require_once BLAKOL_CFW_PLUGIN_DIR . 'src/functions.php';
add_action( 'plugins_loaded', 'blakol_cfw_bootstrap', 10 );
