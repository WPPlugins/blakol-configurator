<?php
/**
 * The Configurator Settings admin page: its markup and the React app's assets.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Admin;
use Blakol\Configurator\Settings\SettingsKeys;
use Blakol\Configurator\Settings\SettingsRepository;
use Blakol\Configurator\Helpers\Assets;
defined( 'ABSPATH' ) || exit;
final class SettingsPage {
	public const PAGE_SLUG = 'blakol-cfw-settings';
	public const SCRIPT_HANDLE = 'blakol-cfw-admin-settings';
	public const BOOT_GLOBAL = 'blakolCfwSettings';
	private string $plugin_file;
	private SettingsRepository $settings;
	public function __construct( string $plugin_file, SettingsRepository $settings ) {
		$this->plugin_file = $plugin_file;
		$this->settings    = $settings;
	}
	public function register(): void {
		add_action( 'admin_menu', [ $this, 'add_menu_page' ] );
		add_action( 'admin_enqueue_scripts', [ $this, 'enqueue_assets' ] );
	}
	public function add_menu_page(): void {
		add_submenu_page(
			'woocommerce',
			__( 'Configurator Settings', 'blakol-configurator' ),
			__( 'Configurator Settings', 'blakol-configurator' ),
			Menu::CAPABILITY,
			self::PAGE_SLUG,
			[ $this, 'render' ]
		);
	}
	public function render(): void {
		echo '<div class="wrap"><div id="blakol-cfw-settings-root"></div></div>';
		do_action( 'blakol_cfw_settings_page_rendered' );
	}
	public function enqueue_assets( $hook_suffix ): void {
		if ( ! $this->is_our_page( (string) $hook_suffix ) ) {
			return;
		}
		$bundle = (string) apply_filters( 'blakol_cfw_settings_bundle', 'assets/admin/build/settings' );
		wp_enqueue_script(
			self::SCRIPT_HANDLE,
			Assets::built_url( $this->plugin_file, $bundle, 'js' ),
			Assets::deps( $this->plugin_file, $bundle ),
			null, // phpcs:ignore WordPress.WP.EnqueuedResourceParameters.MissingVersion -- the version is in the file name (Helpers\Assets).
			true
		);
		wp_set_script_translations(
			self::SCRIPT_HANDLE,
			'blakol-configurator',
			plugin_dir_path( $this->plugin_file ) . 'languages'
		);
		wp_enqueue_style( 'wp-components' );
		wp_enqueue_style(
			self::SCRIPT_HANDLE . '-ui',
			Assets::built_url( $this->plugin_file, $bundle, 'css' ),
			array( 'wp-components' ),
			null // phpcs:ignore WordPress.WP.EnqueuedResourceParameters.MissingVersion -- the version is in the file name (Helpers\Assets).
		);
		wp_style_add_data( self::SCRIPT_HANDLE . '-ui', 'rtl', 'replace' );
		$this->inline_boot_payload();
	}
	private function inline_boot_payload(): void {
		$catalogue = SettingsKeys::all();
		$meta      = array();
		foreach ( $catalogue as $id => $entry ) {
			$meta[ $id ] = array(
				'type'  => (string) $entry['type'],
				'scope' => (string) $entry['scope'],
				'enum'  => isset( $entry['enum'] ) ? array_values( $entry['enum'] ) : null,
				'path'  => (string) $entry['path'],
			);
		}
		$payload = array(
			'restUrl'       => esc_url_raw( rest_url( 'blakol-cfw/v1/' ) ),
			'restNonce'     => wp_create_nonce( 'wp_rest' ),
			'values'        => $this->settings->browser_values(),
			'keys'          => $meta,
			'pluginVersion' => BLAKOL_CFW_VERSION,
		);
		$payload = (array) apply_filters( 'blakol_cfw_admin_boot_payload', $payload, 'settings' );
		$encoded = wp_json_encode( $payload );
		if ( false === $encoded ) {
			$encoded = '{}';
		}
		wp_add_inline_script(
			self::SCRIPT_HANDLE,
			sprintf( 'window.%s = %s;', self::BOOT_GLOBAL, $encoded ),
			'before'
		);
	}
	private function is_our_page( string $hook_suffix ): bool {
		return 'woocommerce_page_' . self::PAGE_SLUG === $hook_suffix;
	}
}
