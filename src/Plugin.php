<?php
/**
 * Main plugin class.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator;
defined( 'ABSPATH' ) || exit;
use Blakol\Configurator\Activation\Installer;
use Blakol\Configurator\Admin\BuilderPage;
use Blakol\Configurator\Admin\Menu;
use Blakol\Configurator\Admin\ProductMetaBox;
use Blakol\Configurator\Api\RestController;
use Blakol\Configurator\Compatibility\CartCheckoutBlocks;
use Blakol\Configurator\Compatibility\Hpos;
use Blakol\Configurator\ConditionalLogic\BuiltinRegistrar as ConditionalLogicBuiltinRegistrar;
use Blakol\Configurator\ConditionalLogic\Engine as ConditionalLogicEngine;
use Blakol\Configurator\ConditionalLogic\Operator\Registry as OperatorRegistry;
use Blakol\Configurator\ConditionalLogic\RuleParser;
use Blakol\Configurator\Database\Cache;
use Blakol\Configurator\Database\Repository\AssignmentRepository;
use Blakol\Configurator\Database\Repository\ConfigurationRepository;
use Blakol\Configurator\Database\Repository\FieldRepository;
use Blakol\Configurator\Database\Repository\FormRepository;
use Blakol\Configurator\Database\Repository\StepRepository;
use Blakol\Configurator\DisplayMode\BuiltinRegistrar as DisplayModeBuiltinRegistrar;
use Blakol\Configurator\DisplayMode\Registry as DisplayModeRegistry;
use Blakol\Configurator\FieldTypes\BuiltinRegistrar;
use Blakol\Configurator\FieldTypes\Registry as FieldTypeRegistry;
use Blakol\Configurator\Frontend\CartIntegration;
use Blakol\Configurator\Frontend\CartViewer;
use Blakol\Configurator\Frontend\FormsForProductResolver;
use Blakol\Configurator\Frontend\ProductPage;
use Blakol\Configurator\Frontend\ScriptLoader;
use Blakol\Configurator\Pricing\Engine as PricingEngine;
use Blakol\Configurator\Pricing\Rule\FlatFeeRule;
use Blakol\Configurator\Pricing\Rule\PercentageRule;
use Blakol\Configurator\Pricing\Rule\QuantityMultiplierRule;
use Blakol\Configurator\Privacy\Eraser as PrivacyEraser;
use Blakol\Configurator\Privacy\Exporter as PrivacyExporter;
use Blakol\Configurator\Privacy\PolicyContent as PrivacyPolicyContent;
use Blakol\Configurator\Privacy\RetentionCron as PrivacyRetentionCron;
use Blakol\Configurator\I18n\LanguageManager;
use Blakol\Configurator\I18n\Loader as I18nLoader;
use Blakol\Configurator\I18n\PolylangIntegration;
use Blakol\Configurator\I18n\StringRegistrar;
use Blakol\Configurator\I18n\TranslatePressIntegration;
use Blakol\Configurator\I18n\Translator;
use Blakol\Configurator\I18n\WpmlIntegration;
final class Plugin {
	private static ?Plugin $instance = null;
	private Container $container;
	private bool $booted = false;
	public static function instance(): Plugin {
		if ( null === self::$instance ) {
			self::$instance = new self();
		}
		return self::$instance;
	}
	private function __construct() {
		$this->container = new Container();
	}
	public function container(): Container {
		return $this->container;
	}
	public function boot(): void {
		if ( $this->booted ) {
			return;
		}
		$this->booted = true;
		$this->register_services();
		$this->register_compatibility_declarations();
		$this->run_pending_migrations();
		$this->register_field_types();
		$this->register_condition_operators();
		$this->register_display_modes();
		$this->register_frontend();
		$this->register_admin();
		$this->register_rest_api();
		$this->register_privacy();
		$this->register_i18n();
		$this->register_cli();
		do_action( 'blakol_cfw_booted', $this->container );
	}
	private function register_services(): void {
		global $wpdb;
		$this->container->share( 'wpdb', $wpdb );
		$this->container->set(
			Cache::class,
			static function (): Cache {
				return new Cache();
			}
		);
		$this->container->set(
			FormRepository::class,
			static function ( Container $c ): FormRepository {
				return new FormRepository( $c->get( 'wpdb' ), $c->get( Cache::class ) );
			}
		);
		$this->container->set(
			FieldRepository::class,
			static function ( Container $c ): FieldRepository {
				return new FieldRepository( $c->get( 'wpdb' ), $c->get( FormRepository::class ) );
			}
		);
		$this->container->set(
			StepRepository::class,
			static function ( Container $c ): StepRepository {
				return new StepRepository( $c->get( 'wpdb' ), $c->get( FormRepository::class ) );
			}
		);
		$this->container->set(
			AssignmentRepository::class,
			static function ( Container $c ): AssignmentRepository {
				return new AssignmentRepository( $c->get( 'wpdb' ), $c->get( FormRepository::class ) );
			}
		);
		$this->container->set(
			FormsForProductResolver::class,
			static function ( Container $c ): FormsForProductResolver {
				return new FormsForProductResolver( $c->get( AssignmentRepository::class ) );
			}
		);
		$this->container->set(
			ScriptLoader::class,
			static function ( Container $c ): ScriptLoader {
				return new ScriptLoader(
					BLAKOL_CFW_PLUGIN_FILE,
					$c->get( FormsForProductResolver::class ),
					$c->get( FieldRepository::class ),
					$c->get( StepRepository::class ),
					$c->get( Cache::class ),
					$c->get( \Blakol\Configurator\Settings\SettingsRepository::class ),
					$c->get( Translator::class ),
					$c->get( FieldTypeRegistry::class )
				);
			}
		);
		$this->container->set(
			ProductPage::class,
			static function ( Container $c ): ProductPage {
				return new ProductPage(
					$c->get( FormsForProductResolver::class ),
					$c->get( \Blakol\Configurator\Settings\SettingsRepository::class )
				);
			}
		);
		$this->container->set(
			FieldTypeRegistry::class,
			static function (): FieldTypeRegistry {
				return new FieldTypeRegistry();
			}
		);
		$this->container->set(
			BuiltinRegistrar::class,
			static function ( Container $c ): BuiltinRegistrar {
				return new BuiltinRegistrar( $c->get( FieldTypeRegistry::class ) );
			}
		);
		$this->container->set(
			DisplayModeRegistry::class,
			static function (): DisplayModeRegistry {
				return new DisplayModeRegistry();
			}
		);
		$this->container->set(
			DisplayModeBuiltinRegistrar::class,
			static function ( Container $c ): DisplayModeBuiltinRegistrar {
				return new DisplayModeBuiltinRegistrar(
					$c->get( DisplayModeRegistry::class )
				);
			}
		);
		$this->container->set(
			ConfigurationRepository::class,
			static function ( Container $c ): ConfigurationRepository {
				return new ConfigurationRepository( $c->get( 'wpdb' ) );
			}
		);
		$this->container->set(
			OperatorRegistry::class,
			static function (): OperatorRegistry {
				return new OperatorRegistry();
			}
		);
		$this->container->set(
			RuleParser::class,
			static function (): RuleParser {
				return new RuleParser();
			}
		);
		$this->container->set(
			ConditionalLogicEngine::class,
			static function ( Container $c ): ConditionalLogicEngine {
				return new ConditionalLogicEngine(
					$c->get( OperatorRegistry::class ),
					$c->get( RuleParser::class )
				);
			}
		);
		$this->container->set(
			ConditionalLogicBuiltinRegistrar::class,
			static function ( Container $c ): ConditionalLogicBuiltinRegistrar {
				return new ConditionalLogicBuiltinRegistrar( $c->get( OperatorRegistry::class ) );
			}
		);
		$this->container->set(
			PricingEngine::class,
			static function (): PricingEngine {
				$engine = new PricingEngine(
					new FlatFeeRule(),
					new PercentageRule(),
					new QuantityMultiplierRule()
				);
				do_action( 'blakol_cfw_pricing_engine', $engine );
				return $engine;
			}
		);
		$this->container->set(
			\Blakol\Configurator\Frontend\ActiveFields::class,
			static function ( Container $c ): \Blakol\Configurator\Frontend\ActiveFields {
				return new \Blakol\Configurator\Frontend\ActiveFields(
					$c->get( ConditionalLogicEngine::class )
				);
			}
		);
		$this->container->set(
			\Blakol\Configurator\Frontend\ShopListButton::class,
			static function ( Container $c ): \Blakol\Configurator\Frontend\ShopListButton {
				return new \Blakol\Configurator\Frontend\ShopListButton( $c->get( FormsForProductResolver::class ) );
			}
		);
		$this->container->set(
			CartIntegration::class,
			static function ( Container $c ): CartIntegration {
				return new CartIntegration(
					$c->get( FormRepository::class ),
					$c->get( FieldRepository::class ),
					$c->get( ConfigurationRepository::class ),
					$c->get( FieldTypeRegistry::class ),
					$c->get( FormsForProductResolver::class ),
					$c->get( ConditionalLogicEngine::class ),
					$c->get( PricingEngine::class ),
					$c->get( \Blakol\Configurator\Frontend\ActiveFields::class )
				);
			}
		);
		$this->container->set(
			\Blakol\Configurator\Admin\OrderItemMeta::class,
			static function ( Container $c ): \Blakol\Configurator\Admin\OrderItemMeta {
				return new \Blakol\Configurator\Admin\OrderItemMeta(
					$c->get( ConfigurationRepository::class )
				);
			}
		);
		$this->container->set(
			CartViewer::class,
			static function ( Container $c ): CartViewer {
				return new CartViewer(
					BLAKOL_CFW_PLUGIN_FILE,
					$c->get( FormRepository::class ),
					$c->get( FieldRepository::class ),
					$c->get( ConfigurationRepository::class ),
					$c->get( FieldTypeRegistry::class ),
					$c->get( PricingEngine::class ),
					$c->get( \Blakol\Configurator\Settings\SettingsRepository::class ),
					$c->get( \Blakol\Configurator\Frontend\ActiveFields::class )
				);
			}
		);
		$this->container->set(
			BuilderPage::class,
			static function ( Container $c ): BuilderPage {
				return new BuilderPage(
					BLAKOL_CFW_PLUGIN_FILE,
					$c->get( FieldTypeRegistry::class ),
					$c->get( \Blakol\Configurator\Settings\SettingsRepository::class )
				);
			}
		);
		$this->container->set(
			Menu::class,
			static function ( Container $c ): Menu {
				return new Menu( $c->get( BuilderPage::class ) );
			}
		);
		$this->container->set(
			\Blakol\Configurator\Admin\SettingsPage::class,
			static function ( Container $c ): \Blakol\Configurator\Admin\SettingsPage {
				return new \Blakol\Configurator\Admin\SettingsPage(
					BLAKOL_CFW_PLUGIN_FILE,
					$c->get( \Blakol\Configurator\Settings\SettingsRepository::class )
				);
			}
		);
		$this->container->set(
			\Blakol\Configurator\Settings\SettingsRepository::class,
			static function ( Container $c ): \Blakol\Configurator\Settings\SettingsRepository {
				unset( $c );
				return new \Blakol\Configurator\Settings\SettingsRepository();
			}
		);
		$this->container->set(
			\Blakol\Configurator\Api\Sanitizer\ConditionSanitizer::class,
			static function ( Container $c ): \Blakol\Configurator\Api\Sanitizer\ConditionSanitizer {
				return new \Blakol\Configurator\Api\Sanitizer\ConditionSanitizer(
					$c->get( FieldRepository::class ),
					$c->get( OperatorRegistry::class )
				);
			}
		);
		$this->container->set(
			\Blakol\Configurator\Api\Sanitizer\PricingSanitizer::class,
			static function (): \Blakol\Configurator\Api\Sanitizer\PricingSanitizer {
				return new \Blakol\Configurator\Api\Sanitizer\PricingSanitizer();
			}
		);
		$this->container->set(
			RestController::class,
			static function ( Container $c ): RestController {
				return new RestController(
					$c->get( FormRepository::class ),
					$c->get( FieldRepository::class ),
					$c->get( AssignmentRepository::class ),
					$c->get( StepRepository::class ),
					$c->get( \Blakol\Configurator\Settings\SettingsRepository::class ),
					$c->get( \Blakol\Configurator\Api\Sanitizer\ConditionSanitizer::class ),
					$c->get( \Blakol\Configurator\Api\Sanitizer\PricingSanitizer::class ),
					$c->get( \Blakol\Configurator\Forms\FormLock::class ),
					$c->get( FieldTypeRegistry::class ),
					$c->get( DisplayModeRegistry::class )
				);
			}
		);
		$this->container->set(
			\Blakol\Configurator\Forms\FormLock::class,
			static function ( Container $c ): \Blakol\Configurator\Forms\FormLock {
				unset( $c );
				return new \Blakol\Configurator\Forms\FormLock();
			}
		);
		$this->container->set(
			\Blakol\Configurator\Api\FormGraphController::class,
			static function ( Container $c ): \Blakol\Configurator\Api\FormGraphController {
				return new \Blakol\Configurator\Api\FormGraphController(
					$c->get( FormRepository::class ),
					$c->get( Cache::class ),
					$c->get( \Blakol\Configurator\Forms\FormLock::class )
				);
			}
		);
		$this->container->set(
			\Blakol\Configurator\Api\SettingsController::class,
			static function ( Container $c ): \Blakol\Configurator\Api\SettingsController {
				return new \Blakol\Configurator\Api\SettingsController(
					$c->get( \Blakol\Configurator\Settings\SettingsRepository::class )
				);
			}
		);
		$this->container->set(
			ProductMetaBox::class,
			static function ( Container $c ): ProductMetaBox {
				return new ProductMetaBox(
					$c->get( AssignmentRepository::class ),
					$c->get( FormRepository::class ),
					BLAKOL_CFW_PLUGIN_FILE
				);
			}
		);
		$this->container->set(
			I18nLoader::class,
			static function (): I18nLoader {
				return new I18nLoader();
			}
		);
		$this->container->set(
			Translator::class,
			static function (): Translator {
				return new Translator();
			}
		);
		$this->container->set(
			StringRegistrar::class,
			static function ( Container $c ): StringRegistrar {
				return new StringRegistrar(
					$c->get( FormRepository::class ),
					$c->get( FieldRepository::class ),
					$c->get( StepRepository::class )
				);
			}
		);
		$this->container->set(
			WpmlIntegration::class,
			static function ( Container $c ): WpmlIntegration {
				return new WpmlIntegration( $c->get( StringRegistrar::class ) );
			}
		);
		$this->container->set(
			PolylangIntegration::class,
			static function ( Container $c ): PolylangIntegration {
				return new PolylangIntegration( $c->get( StringRegistrar::class ) );
			}
		);
		$this->container->set(
			TranslatePressIntegration::class,
			static function (): TranslatePressIntegration {
				return new TranslatePressIntegration();
			}
		);
		$this->container->set(
			LanguageManager::class,
			static function (): LanguageManager {
				return new LanguageManager();
			}
		);
		$this->container->set(
			PrivacyExporter::class,
			static function ( Container $c ): PrivacyExporter {
				return new PrivacyExporter(
					$c->get( ConfigurationRepository::class ),
					$c->get( FormRepository::class ),
					$c->get( FieldRepository::class )
				);
			}
		);
		$this->container->set(
			PrivacyEraser::class,
			static function ( Container $c ): PrivacyEraser {
				return new PrivacyEraser( $c->get( ConfigurationRepository::class ) );
			}
		);
		$this->container->set(
			PrivacyPolicyContent::class,
			static function (): PrivacyPolicyContent {
				return new PrivacyPolicyContent();
			}
		);
		$this->container->set(
			PrivacyRetentionCron::class,
			static function ( Container $c ): PrivacyRetentionCron {
				return new PrivacyRetentionCron(
					$c->get( \Blakol\Configurator\Settings\SettingsRepository::class ),
					$c->get( ConfigurationRepository::class )
				);
			}
		);
		do_action( 'blakol_cfw_register_services', $this->container );
	}
	private function register_compatibility_declarations(): void {
		( new Hpos( BLAKOL_CFW_PLUGIN_FILE ) )->register();
		( new CartCheckoutBlocks( BLAKOL_CFW_PLUGIN_FILE ) )->register();
	}
	private function register_field_types(): void {
		$this->container->get( BuiltinRegistrar::class )->register();
		do_action( 'blakol_cfw_register_field_types', $this->container );
	}
	private function register_condition_operators(): void {
		$this->container->get( ConditionalLogicBuiltinRegistrar::class )->register();
	}
	private function register_display_modes(): void {
		$this->container->get( DisplayModeBuiltinRegistrar::class )->register();
	}
	private function register_frontend(): void {
		$this->container->get( ScriptLoader::class )->register();
		$this->container->get( ProductPage::class )->register();
		$this->container->get( CartIntegration::class )->register();
		$this->container->get( \Blakol\Configurator\Frontend\ShopListButton::class )->register();
		$this->container->get( CartViewer::class )->register();
		$this->container->get( \Blakol\Configurator\Admin\OrderItemMeta::class )->register();
		( new \Blakol\Configurator\Compatibility\TranslatePress() )->register();
		do_action( 'blakol_cfw_register_frontend', $this->container );
	}
	private function register_admin(): void {
		if ( ! is_admin() ) {
			return;
		}
		$this->container->get( Menu::class )->register();
		$this->container->get( BuilderPage::class )->register();
		$this->container->get( \Blakol\Configurator\Admin\SettingsPage::class )->register();
		$this->container->get( ProductMetaBox::class )->register();
		do_action( 'blakol_cfw_register_admin', $this->container );
	}
	private function register_rest_api(): void {
		$this->container->get( RestController::class )->register();
		$this->container->get( \Blakol\Configurator\Api\FormGraphController::class )->register();
		$this->container->get( \Blakol\Configurator\Api\SettingsController::class )->register();
		do_action( 'blakol_cfw_register_rest_api', $this->container );
	}
	private function register_i18n(): void {
		$this->container->get( I18nLoader::class )->register();
		$this->container->get( WpmlIntegration::class )->register();
		$this->container->get( PolylangIntegration::class )->register();
		$this->container->get( TranslatePressIntegration::class )->register();
		do_action( 'blakol_cfw_register_i18n', $this->container );
	}
	private function register_privacy(): void {
		$this->container->get( PrivacyExporter::class )->register();
		$this->container->get( PrivacyEraser::class )->register();
		$this->container->get( PrivacyPolicyContent::class )->register();
		$this->container->get( PrivacyRetentionCron::class )->register();
	}
	private function register_cli(): void {
		if ( ! defined( 'WP_CLI' ) || ! WP_CLI ) {
			return;
		}
		do_action( 'blakol_cfw_register_cli', $this->container );
	}
	private function run_pending_migrations(): void {
		if ( Installer::is_install_up_to_date() ) {
			return;
		}
		Installer::install_or_upgrade();
	}
	private function __clone() {}
	public function __wakeup(): void {
		throw new \RuntimeException( 'Cannot unserialize singleton.' );
	}
}
