<?php
/**
 * Plugin activation entry point.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Activation;
defined( 'ABSPATH' ) || exit;
final class Installer {
	public const OPTION_INSTALLED_VERSION = 'blakol_cfw_installed_version';
	public static function activate(): void {
		self::install_or_upgrade();
		\Blakol\Configurator\Privacy\RetentionCron::schedule();
	}
	public static function deactivate(): void {
		\Blakol\Configurator\Privacy\RetentionCron::unschedule();
	}
	public static function is_install_up_to_date(): bool {
		return get_option( self::OPTION_INSTALLED_VERSION ) === BLAKOL_CFW_VERSION;
	}
	public static function install_or_upgrade(): void {
		global $wpdb;
		$migrations_path = BLAKOL_CFW_PLUGIN_DIR . 'src/Activation/migrations';
		( new Migrator( $wpdb, $migrations_path ) )->run();
		update_option( self::OPTION_INSTALLED_VERSION, BLAKOL_CFW_VERSION, false );
	}
}
