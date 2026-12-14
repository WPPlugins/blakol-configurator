<?php
/**
 * Plugin uninstall handler.
 *
 * Fires when the user clicks "Delete" on the plugin in WP admin (NOT on
 * deactivation). The work is in {@see \Blakol\Configurator\Activation\Uninstaller}:
 * it clears the scheduled events and keeps the FORMs and CONFIGURATIONs
 * unless the owner opted in to data removal in the plugin settings.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
defined( 'WP_UNINSTALL_PLUGIN' ) || exit;
if ( ! class_exists( \Blakol\Configurator\Activation\Uninstaller::class ) ) {
	if ( ! file_exists( __DIR__ . '/vendor/autoload.php' ) ) {
		return;
	}
	require_once __DIR__ . '/vendor/autoload.php';
}
\Blakol\Configurator\Activation\Uninstaller::run(
	WP_UNINSTALL_PLUGIN,
	[
	]
);
