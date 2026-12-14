<?php
/**
 * Daily cleanup of old CONFIGURATIONs, driven by the `data_retention_days` setting.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Privacy;
use Blakol\Configurator\Database\Repository\ConfigurationRepository;
use Blakol\Configurator\Domain\Configuration;
use Blakol\Configurator\Settings\SettingsRepository;
defined( 'ABSPATH' ) || exit;
final class RetentionCron {
	public const CRON_HOOK = 'blakol_cfw_privacy_retention_sweep';
	public const BATCH_LIMIT = 1000;
	private SettingsRepository $settings;
	private ConfigurationRepository $configurations;
	public function __construct( SettingsRepository $settings, ConfigurationRepository $configurations ) {
		$this->settings       = $settings;
		$this->configurations = $configurations;
	}
	public function register(): void {
		add_action( self::CRON_HOOK, array( $this, 'run_via_action' ) );
		add_action( 'init', array( $this, 'ensure_scheduled' ), 0 );
	}
	public function run_via_action(): void {
		$this->run();
	}
	public function ensure_scheduled(): void {
		if ( false === wp_next_scheduled( self::CRON_HOOK ) ) {
			wp_schedule_event( time() + HOUR_IN_SECONDS, 'daily', self::CRON_HOOK );
		}
	}
	public static function schedule(): void {
		if ( false === wp_next_scheduled( self::CRON_HOOK ) ) {
			wp_schedule_event( time() + HOUR_IN_SECONDS, 'daily', self::CRON_HOOK );
		}
	}
	public static function unschedule(): void {
		$timestamp = wp_next_scheduled( self::CRON_HOOK );
		if ( false !== $timestamp ) {
			wp_unschedule_event( $timestamp, self::CRON_HOOK, array() );
		}
		wp_clear_scheduled_hook( self::CRON_HOOK );
	}
	public function run(): int {
		$days = (int) $this->settings->data_retention_days();
		if ( $days < 1 ) {
			return 0;
		}
		$statuses = (array) apply_filters(
			'blakol_cfw_retention_statuses',
			array(
				Configuration::STATUS_DRAFT,
				Configuration::STATUS_IN_CART,
				Configuration::STATUS_ABANDONED,
			)
		);
		$deleted = $this->configurations->delete_expired_unordered( $days, self::BATCH_LIMIT, $statuses );
		do_action( 'blakol_cfw_privacy_retention_swept', $deleted, $days );
		return $deleted;
	}
}
