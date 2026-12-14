<?php
/**
 * Admin builder page: its markup and the React app's assets.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Admin;
use Blakol\Configurator\FieldTypes\Registry as FieldTypeRegistry;
use Blakol\Configurator\Helpers\Assets;
defined( 'ABSPATH' ) || exit;
final class BuilderPage {
	public const PAGE_SLUG = 'blakol-cfw';
	public const SCRIPT_HANDLE = 'blakol-cfw-admin-builder';
	public const BOOT_GLOBAL = 'blakolCfwAdmin';
	private string $plugin_file;
	private FieldTypeRegistry $field_types;
	private \Blakol\Configurator\Settings\SettingsRepository $settings;
	public function __construct(
		string $plugin_file,
		FieldTypeRegistry $field_types,
		\Blakol\Configurator\Settings\SettingsRepository $settings
	) {
		$this->plugin_file = $plugin_file;
		$this->field_types = $field_types;
		$this->settings    = $settings;
	}
	public function register(): void {
		add_action( 'admin_enqueue_scripts', [ $this, 'enqueue_assets' ] );
	}
	public function render(): void {
		?>
		<div class="wrap blakol-cfw-admin">
			<h1 class="wp-heading-inline"><?php esc_html_e( 'Configurator', 'blakol-configurator' ); ?></h1>
			<hr class="wp-header-end">
			<div id="blakol-cfw-builder-root"></div>
		</div>
		<?php
	}
	public function enqueue_assets( $hook_suffix ): void {
		if ( ! $this->is_our_page( (string) $hook_suffix ) ) {
			return;
		}
		$bundle = (string) apply_filters( 'blakol_cfw_builder_bundle', 'assets/admin/build/builder' );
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
		if ( file_exists( Assets::built_path( $this->plugin_file, $bundle, 'css' ) ) ) {
			wp_enqueue_style(
				self::SCRIPT_HANDLE . '-ui',
				Assets::built_url( $this->plugin_file, $bundle, 'css' ),
				[ 'wp-components' ],
				null // phpcs:ignore WordPress.WP.EnqueuedResourceParameters.MissingVersion -- the version is in the file name (Helpers\Assets).
			);
			wp_style_add_data( self::SCRIPT_HANDLE . '-ui', 'rtl', 'replace' );
		}
		if ( function_exists( 'wp_enqueue_editor' ) ) {
			wp_enqueue_editor();
		}
		if ( function_exists( 'wp_enqueue_media' ) ) {
			wp_enqueue_media();
		}
		do_action( 'blakol_cfw_enqueue_builder', $this->plugin_file );
		$this->inline_boot_payload();
	}
	private function inline_boot_payload(): void {
		$payload = [
			'restUrl'            => esc_url_raw( rest_url( 'blakol-cfw/v1/' ) ),
			'restNonce'          => wp_create_nonce( 'wp_rest' ),
			'fieldTypes'         => $this->field_type_catalog(),
			'settingsDefaults'   => $this->settings->form_settings_defaults(),
			'defaultDisplayMode' => $this->settings->default_display_mode(),
			'previewContext'     => $this->preview_context(),
			'pluginVersion'      => BLAKOL_CFW_VERSION,
		];
		$payload = (array) apply_filters( 'blakol_cfw_admin_boot_payload', $payload, 'builder' );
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
	private function preview_context(): array {
		return [
			'currency_symbol' => function_exists( 'get_woocommerce_currency_symbol' )
				? html_entity_decode( get_woocommerce_currency_symbol(), ENT_QUOTES, 'UTF-8' )
				: '',
			'currency_format' => \Blakol\Configurator\Helpers\CurrencyFormat::params( $this->settings ),
			'currency_rate'   => \Blakol\Configurator\Helpers\CurrencyConverter::current_rate(),
		];
	}
	private function field_type_catalog(): array {
		$catalog = [];
		foreach ( $this->field_types->all() as $field_type ) {
			$catalog[] = [
				'type'          => $field_type->type(),
				'label'         => $field_type->label(),
				'category'      => $field_type->category(),
				'supports'      => $field_type->supports(),
				'defaultConfig' => (object) $field_type->default_config(),
			];
		}
		return $catalog;
	}
	private function is_our_page( string $hook_suffix ): bool {
		return '' !== $hook_suffix
			&& false !== strpos( $hook_suffix, '_page_' . self::PAGE_SLUG );
	}
}
